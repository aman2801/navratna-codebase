import { vi } from 'vitest';

// Must be set before any route or middleware module loads JWT_SECRET
process.env.JWT_SECRET = 'test-secret-key-navratna-2024-min32chars';
process.env.BASE_URL   = 'http://localhost:3000';
process.env.UPLOAD_DIR = 'uploads';

// Mock fs so upload.ts does not call fs.mkdirSync at module load time
vi.mock('fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('fs')>();
  return {
    ...actual,
    mkdirSync: vi.fn(),
  };
});

// Mock multer so file-upload routes don't touch the filesystem.
// When the request has header x-mock-upload: true, req.file is injected.
// Since multer normally parses multipart bodies, we also copy req.body fields
// from the JSON-parsed body (express.json handles this when content-type is JSON).
vi.mock('multer', () => {
  const multerMock = () => ({
    single: (_fieldName: string) => (req: any, _res: any, next: any) => {
      if (req.headers['x-mock-upload'] === 'true') {
        req.file = {
          filename:     'test-uuid-photo.jpg',
          originalname: 'test.jpg',
          mimetype:     'image/jpeg',
          size:         1024,
          path:         'uploads/visits/test-uuid-photo.jpg',
        };
        // Merge any JSON body fields so routes can read req.body.visitId, etc.
        // Tests send body as JSON with content-type application/json
        if (!req.body) req.body = {};
      }
      next();
    },
  });
  (multerMock as any).diskStorage = vi.fn().mockReturnValue({});
  return { default: multerMock };
});
