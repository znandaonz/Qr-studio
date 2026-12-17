import express, {type NextFunction, type Request, type Response} from 'express';
import fs from 'fs';
import path from 'path';
import QRCode from 'qrcode';
import {fileURLToPath} from 'url';
import {createServer as createViteServer} from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MAX_TEXT_LENGTH = 2953;

const SIZE_PRESETS: Record<string, number> = {
  small: 256,
  medium: 384,
  large: 512,
};

type ErrorLevel = 'L' | 'M' | 'Q' | 'H';
const ERROR_LEVELS = new Set<ErrorLevel>(['L', 'M', 'Q', 'H']);
const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

interface ValidatedQRParams {
  text: string;
  sizeKey: string;
  targetPx: number;
  ecLevel: ErrorLevel;
  fillColor: string;
  backColor: string;
}

function parseAndValidatePayload(payload: unknown): ValidatedQRParams {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new ValidationError('Request body must be a JSON object.');
  }

  const body = payload as Record<string, unknown>;
  const rawText = body.text;
  if (typeof rawText !== 'string') {
    throw new ValidationError('Please enter text or a URL to generate a QR code.');
  }

  const text = rawText.trim();
  if (!text) {
    throw new ValidationError('Input cannot be empty. Please enter text or a URL.');
  }

  if (text.length > MAX_TEXT_LENGTH) {
    throw new ValidationError(
      `Input exceeds the maximum length of ${MAX_TEXT_LENGTH} characters.`
    );
  }

  const sizeKey = body.size === undefined ? 'medium' : body.size;
  if (typeof sizeKey !== 'string' || !(sizeKey in SIZE_PRESETS)) {
    throw new ValidationError('Invalid size option. Choose small, medium, or large.');
  }
  const targetPx = SIZE_PRESETS[sizeKey];

  const rawEc = body.error_correction === undefined ? 'M' : body.error_correction;
  if (typeof rawEc !== 'string') {
    throw new ValidationError('Invalid error correction level. Choose L, M, Q, or H.');
  }
  const ecUpper = rawEc.toUpperCase() as ErrorLevel;
  if (!ERROR_LEVELS.has(ecUpper)) {
    throw new ValidationError('Invalid error correction level. Choose L, M, Q, or H.');
  }

  const fillColor = body.fill_color === undefined ? '#0F172A' : body.fill_color;
  const backColor = body.back_color === undefined ? '#FFFFFF' : body.back_color;

  if (typeof fillColor !== 'string' || !HEX_COLOR_RE.test(fillColor)) {
    throw new ValidationError('Foreground color must be a valid 6-digit hex code.');
  }
  if (typeof backColor !== 'string' || !HEX_COLOR_RE.test(backColor)) {
    throw new ValidationError('Background color must be a valid 6-digit hex code.');
  }

  if (fillColor.toLowerCase() === backColor.toLowerCase()) {
    throw new ValidationError(
      'Foreground and background colors must be different so the QR code can be scanned.'
    );
  }

  return {
    text,
    sizeKey,
    targetPx,
    ecLevel: ecUpper,
    fillColor,
    backColor,
  };
}

async function renderQrPng(params: ValidatedQRParams): Promise<Buffer> {
  return QRCode.toBuffer(params.text, {
    type: 'png',
    width: params.targetPx,
    margin: 3,
    errorCorrectionLevel: params.ecLevel,
    color: {
      dark: params.fillColor,
      light: params.backColor,
    },
  });
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({limit: '64kb'}));

  // Handle malformed JSON bodies cleanly
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError && 'status' in err) {
      res.status(400).json({success: false, error: 'Invalid JSON request body.'});
      return;
    }
    next(err);
  });

  app.get('/api/health', (_req, res) => {
    res.json({status: 'ok'});
  });

  app.post('/api/generate', async (req, res) => {
    try {
      const params = parseAndValidatePayload(req.body);
      const pngBuffer = await renderQrPng(params);
      const base64 = pngBuffer.toString('base64');

      res.json({
        success: true,
        image: `data:image/png;base64,${base64}`,
        filename: 'qrcode.png',
        meta: {
          width: params.targetPx,
          height: params.targetPx,
          error_correction: params.ecLevel,
          length: params.text.length,
        },
      });
    } catch (err) {
      if (err instanceof ValidationError) {
        res.status(400).json({success: false, error: err.message});
        return;
      }
      const message = err instanceof Error ? err.message : '';
      if (message.toLowerCase().includes('too big') || message.toLowerCase().includes('overflow')) {
        res.status(400).json({
          success: false,
          error:
            'Content is too dense for the selected error correction level. Try shorter text or a lower level.',
        });
        return;
      }
      res.status(500).json({
        success: false,
        error: 'Unable to generate QR code. Please check your input and try again.',
      });
    }
  });

  app.post('/api/download', async (req, res) => {
    try {
      const params = parseAndValidatePayload(req.body);
      const pngBuffer = await renderQrPng(params);

      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Content-Disposition', 'attachment; filename="qrcode.png"');
      res.send(pngBuffer);
    } catch (err) {
      if (err instanceof ValidationError) {
        res.status(400).json({success: false, error: err.message});
        return;
      }
      res.status(500).json({
        success: false,
        error: 'Unable to export PNG right now. Please try again.',
      });
    }
  });

  // Expose Flask static assets & template preview route for verification
  const staticDir = path.resolve(__dirname, 'static');
  const templatePath = path.resolve(__dirname, 'templates/index.html');
  if (fs.existsSync(staticDir)) {
    app.use('/static', express.static(staticDir));
  }
  if (fs.existsSync(templatePath)) {
    app.get('/flask-ui', (_req, res) => {
      res.sendFile(templatePath);
    });
  }

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`QR Studio server running at http://0.0.0.0:${PORT}`);
  });
}

startServer();
