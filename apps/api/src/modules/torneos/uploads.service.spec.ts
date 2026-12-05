import { BadRequestException } from '@nestjs/common';
import { UploadsService } from './uploads.service';

jest.mock('@vercel/blob', () => ({ put: jest.fn().mockResolvedValue({ url: 'https://blob/torneos/foto.jpg' }) }));

describe('UploadsService', () => {
  const service = new UploadsService();

  it('rechaza un contentType fuera del allowlist', async () => {
    await expect(service.subir('x.exe', Buffer.from('x'), 'application/x-msdownload')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('acepta un tipo permitido y sube el archivo', async () => {
    const res = await service.subir('foto.jpg', Buffer.from('x'), 'image/jpeg');
    expect(res.url).toBe('https://blob/torneos/foto.jpg');
  });

  it('sanitiza nombres con separadores de ruta', async () => {
    const { put } = await import('@vercel/blob');
    await service.subir('../../etc/passwd.jpg', Buffer.from('x'), 'image/jpeg');
    expect((put as jest.Mock).mock.calls.at(-1)?.[0]).toBe('torneos/passwd.jpg');
  });
});
