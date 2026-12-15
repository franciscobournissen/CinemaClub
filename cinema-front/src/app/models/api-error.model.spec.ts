import { extractErrorMessage } from './api-error.model';

describe('extractErrorMessage', () => {
  it('reads the error field of a JSON body', () => {
    expect(extractErrorMessage({ status: 409, error: { error: 'Tiene funciones', status: 409 } })).toBe('Tiene funciones');
  });

  it('reads a plain string body', () => {
    expect(extractErrorMessage({ status: 400, error: 'Título requerido' })).toBe('Título requerido');
  });

  it('falls back to the generic or given message', () => {
    expect(extractErrorMessage({ status: 500, error: null })).toBe('Ocurrió un error inesperado. Intentá de nuevo.');
    expect(extractErrorMessage(undefined, 'Falló')).toBe('Falló');
    expect(extractErrorMessage({ error: {} })).toBe('Ocurrió un error inesperado. Intentá de nuevo.');
  });
});
