# 003 · Cópia de segurança automática
Marco: 0 · Rótulo: AFK · Bloqueado por: 001

## Resultado para o usuário
Toda vez que o sistema liga (e antes de qualquer atualização dos dados), uma cópia vai para `C:\PortifolioCarreira\backups\`. Ficam as 30 mais recentes.

## Critérios de aceite (Dado/Quando/Então)
1. Quando o sistema liga, então aparece uma pasta nova em `backups/` com a cópia, que abre e tem as mesmas Entregas.
2. Dado 31 cópias, quando sai uma nova, então a mais antiga é removida.

## Decisões já tomadas
Spec M0, decisão 8; ADR 0003.

## Onde testar (costuras)
Core (pasta temporária).

## Fora de escopo
Backup a cada 24 h, anexos e restaurar (M1, ticket 111).
