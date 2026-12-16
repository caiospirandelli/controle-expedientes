# Controle de Expedientes

Painel para acompanhar prazos de expedientes (semáforo de vencimento, etapas, etiquetas, vínculo entre retornos do mesmo caso, lixeira e exportação para Excel/PDF).

- Página estática: `index.html`, `app.js`, `styles.css`.
- Dados: Supabase com login; cada usuário só acessa os próprios registros (RLS). Esquema em `supabase/schema.sql`.
- Sem `config.js` preenchido, funciona em modo local (dados só no navegador).

Este repositório não contém dados de expedientes.
