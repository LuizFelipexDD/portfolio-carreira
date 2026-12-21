// Testes de restaurar, cópia e migração: banco SQLite real, cópias e às vezes processos filhos.
// Sozinhos levam 1 a 2 s, mas na suíte inteira (um worker por núcleo no Windows; provável pausa de disco,
// talvez o antivírus lendo cada arquivo novo em .tmp/) um teste chega a 8 a 11 s e estourava os 5 s padrão.
// O estouro deixava o teste ainda rodando com o banco aberto, e o afterEach falhava com EPERM ao apagar
// a pasta: o EPERM era consequência, não causa. Aqui só o tempo limite desses arquivos aumenta;
// nada do que os testes conferem muda.
import { vi } from "vitest";

export const SLOW_IO_TIMEOUT_MS = 30_000;

/** Chame no topo do arquivo de teste: vale só para esse arquivo. */
export function setSlowIoTimeout(): void {
  vi.setConfig({ testTimeout: SLOW_IO_TIMEOUT_MS, hookTimeout: SLOW_IO_TIMEOUT_MS });
}
