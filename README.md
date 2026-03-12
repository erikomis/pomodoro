# PosturePomodoro

Aplicativo desktop para macOS que combina a técnica Pomodoro com detecção automática de postura via câmera.

O timer **pausa automaticamente** quando a postura está incorreta. No **Hardcore Focus Mode**, o Pomodoro só continua quando você se endireita.

---

## Funcionalidades

- Timer Pomodoro com pausa curta, pausa longa e progresso em dots
- Detecção de postura em tempo real via MediaPipe (ângulo nariz → ombro → quadril)
- Hardcore Focus Mode — timer bloqueado com postura ruim
- Notificações do sistema ao completar Pomodoros e detectar postura incorreta
- Estatísticas com gráficos (pomodoros/dia, focus score, minutos focados)
- Configurações persistidas: durações, thresholds de ângulo, intervalo de verificação

---

## Requisitos

| Ferramenta | Versão mínima |
|------------|---------------|
| Rust       | 1.77          |
| Node.js    | 20            |
| Python     | 3.10          |
| Xcode Command Line Tools | — |

```sh
# Rust
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh

# Node (via nvm)
nvm install 20 && nvm use 20

# Tauri CLI
cargo install tauri-cli --version "^2"
```

---

## Setup

### 1. Instalar dependências do frontend

```sh
npm install
```

### 2. Configurar o AI service

```sh
cd ai-service
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

### 3. Gerar ícones (necessário apenas para build de produção)

```sh
brew install librsvg        # conversor SVG → PNG
bash scripts/generate-icons.sh
```

---

## Rodar em desenvolvimento

Abra **dois terminais**:

**Terminal 1 — AI service** (precisa rodar nativo no macOS para acessar a câmera)

```sh
cd ai-service
source .venv/bin/activate
uvicorn main:app --port 8000
```

**Terminal 2 — App Tauri**

```sh
npm run tauri dev
```

---

## Build de produção

```sh
# Certifique-se de ter gerado os ícones antes
npm run tauri build
# O .dmg estará em src-tauri/target/release/bundle/dmg/
```

---

## Arquitetura

```
PosturePomodoro
│
├── src/                    Frontend React (Vite)
│   ├── views/
│   │   ├── TimerView.jsx   Timer + postura + auto-save por pomodoro
│   │   ├── StatsView.jsx   Gráficos de histórico (recharts)
│   │   └── SettingsView.jsx Configurações persistidas
│   └── components/
│       ├── NavBar.jsx
│       └── PostureIndicator.jsx
│
├── src-tauri/              Backend Rust (Tauri v2)
│   └── src/lib.rs          Comandos: check_posture, load/save config+history
│
├── ai-service/             Serviço Python (FastAPI + MediaPipe)
│   └── main.py             Thread contínua de captura + endpoint /posture
│
└── docker-compose.yml      Para rodar o AI service em Linux (com /dev/video0)
```

### Fluxo de postura

```
Webcam → thread background → frame → MediaPipe Pose
→ ângulo(nariz, ombro, quadril)
→ classificação (good / warning / bad)
→ GET /posture → Tauri → React → pausa/retoma o timer
```

### Thresholds padrão

| Estado  | Ângulo         |
|---------|----------------|
| good    | ≥ 170°         |
| warning | 150° – 169°    |
| bad     | < 150°         |

Configurável em Settings > Postura.

---

## Estrutura de dados

Config e histórico ficam em:
`~/Library/Application Support/com.posturepomodoro.app/`

```
config.json    → preferências do usuário
history.json   → array de sessões (máx. 365 entradas)
```

Cada sessão salva:
```json
{
  "date": "2026-03-12",
  "timestamp": 1741737600,
  "pomodoros": 1,
  "focusSecs": 1500,
  "goodSecs": 1320
}
```

---

## Troubleshooting

**AI service não conecta**
- Verifique se `uvicorn` está rodando em `localhost:8000`
- Acesse `http://localhost:8000/health` no browser

**Câmera não detectada**
- Conceda permissão de câmera para o Terminal nas Preferências do sistema

**Tauri não compila**
- Verifique Xcode Command Line Tools: `xcode-select --install`
- Atualize Rust: `rustup update`
