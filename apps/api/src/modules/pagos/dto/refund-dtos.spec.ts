import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { GatewayPago } from '@profutbol/shared-types';
import { AnularVentaDto } from '../../ventas/dto/anular-venta.dto';
import { CrearReembolsoReservaDto } from './crear-reembolso-reserva.dto';

describe('Refund DTOs reject TRANSFERENCIA', () => {
  it.each([
    ['AnularVentaDto', AnularVentaDto],
    ['CrearReembolsoReservaDto', CrearReembolsoReservaDto],
  ])('%s rejects TRANSFERENCIA and accepts EFECTIVO', async (_name, DtoClass) => {
    const bad: object = plainToInstance(DtoClass as any, { metodoPago: GatewayPago.TRANSFERENCIA });
    const badErrors = await validate(bad);
    expect(badErrors.some((e) => e.property === 'metodoPago')).toBe(true);

    const good: object = plainToInstance(DtoClass as any, { metodoPago: GatewayPago.EFECTIVO });
    const goodErrors = await validate(good);
    expect(goodErrors.some((e) => e.property === 'metodoPago')).toBe(false);
  });
});
