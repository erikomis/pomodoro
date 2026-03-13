# PosturePomodoro

Aplicativo desktop para macOS que combina a técnica Pomodoro com detecção automática de postura via câmera.

O timer **pausa automaticamente** quando a postura está incorreta. No **Hardcore Focus Mode**, o Pomodoro só continua quando você se endireita.

---

## Funcionalidades

- Timer Pomodoro com pausa curta, pausa longa e progresso em dots
- Detecção de postura em tempo real via MediaPipe (score 0–100 baseado em altura da cabeça e simetria dos ombros)
- Hardcore Focus Mode — timer bloqueado enquanto a postura estiver ruim
- Controle de distrações — pausa apps de música (Deep Focus) ou bloqueia apps como Spotify, Discord e Netflix (Hardcore)
- Ruído branco gerado localmente (Web Audio API) durante o foco — ativável nas configurações
- Notificações do sistema ao completar Pomodoros e detectar postura incorreta
- Estatísticas com gráficos (Pomodoros/dia, Focus Score, minutos focados)
- Configurações persistidas: durações, thresholds de postura, intervalo de verificação

---

## Stack

| Camada     | Tecnologia                           |
|------------|--------------------------------------|
| Frontend   | React 18 + TypeScript + Tailwind CSS |
| Desktop    | Tauri v2 (Rust)                      |
| AI Service | Python + FastAPI + MediaPipe         |
| Gráficos   | Recharts                             |
| Build      | Vite 5                               |

---

## Requisitos

| Ferramenta               | Versão mínima |
|--------------------------|---------------|
| Rust                     | 1.77          |
| Node.js                  | 20            |
| Python                   | 3.10          |
| Xcode Command Line Tools | —             |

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

### 3. Gerar ícones (apenas para build de produção)

```sh
brew install librsvg
bash scripts/generate-icons.sh
```

---

## Rodar em desenvolvimento

Abra **dois terminais**:

**Terminal 1 — AI service** (deve rodar nativo no macOS para acessar a câmera)

```sh
cd ai-service
source .venv/bin/activate
uvicorn main:app --port 8000
```

### Terminal 2 — App Tauri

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

```text
PosturePomodoro
│
├── src/                      Frontend React + TypeScript (Vite)
│   ├── views/
│   │   ├── TimerView.tsx     Timer + postura + distração + auto-save
│   │   ├── StatsView.tsx     Gráficos de histórico (Recharts)
│   │   └── SettingsView.tsx  Configurações persistidas
│   ├── components/
│   │   ├── NavBar.tsx
│   │   └── PostureIndicator.tsx
│   └── hooks/
│       ├── usePosture.ts     WebSocket/polling para atualizações de postura
│       ├── useDistractions.ts Verifica apps de distração em execução
│       ├── useConfig.ts      Carrega e salva configurações
│       ├── useAlertSound.ts  Feedback de áudio ao bloquear
│       └── useWhiteNoise.ts  Ruído branco durante o foco (Web Audio API)
│
├── src-tauri/                Backend Rust (Tauri v2)
│   └── src/
│       ├── lib.rs            Entry point, loop do timer, handlers
│       ├── timer.rs          Comandos: timer_start/pause/resume/reset
│       ├── ai_service.rs     Gerencia subprocesso Python + chama /posture
│       ├── config.rs         Comandos: load_config, save_config
│       ├── session.rs        Comandos: save_session, load_history
│       └── distraction.rs    Comando: check_and_pause_distractions
│
├── ai-service/               Serviço Python (FastAPI + MediaPipe)
│   └── main.py               Thread contínua de captura + endpoints
│
└── docker-compose.yml        Para rodar o AI service em Linux (com /dev/video0)
```

### Fluxo de postura

```text
Webcam → thread background → frame → MediaPipe Pose Landmarker
→ score 0–100 (altura da cabeça 70% + simetria dos ombros 30%)
→ classificação (good / warning / bad)
→ WebSocket /ws/posture → React → pausa/retoma o timer
```

### Thresholds padrão

| Estado  | Score  |
|---------|--------|
| good    | ≥ 80   |
| warning | 60–79  |
| bad     | < 60   |

Configurável em Settings > Postura.

### Modos de foco (distração)

| Modo       | Comportamento                                                         |
|------------|-----------------------------------------------------------------------|
| None       | Sem controle de distração                                             |
| Deep Focus | Pausa apps de música automaticamente                                  |
| Hardcore   | Detecta e bloqueia apps como Spotify, Discord, Twitter, Netflix, etc. |

#### Suporte por plataforma — pausa de música

| Mecanismo           | macOS | Linux  | Windows        |
|---------------------|-------|--------|----------------|
| AppleScript         | ✓     | —      | —              |
| `playerctl` (MPRIS) | —     | ✓ *    | —              |
| WinRT MediaSession  | —     | —      | ✓ Win 10 1903+ |

\* Linux requer `playerctl`: `sudo apt install playerctl` / `sudo pacman -S playerctl`

---

## Estrutura de dados

Config e histórico ficam em:
`~/Library/Application Support/com.posturepomodoro.app/`

```text
config.json    → preferências do usuário
history.json   → array de sessões (máx. 365 entradas, FIFO)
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

### AI service não conecta

- Verifique se `uvicorn` está rodando: acesse `http://localhost:8000/health` no browser

### Câmera não detectada

- Conceda permissão de câmera para o Terminal nas Preferências do sistema

### Tauri não compila

- Verifique Xcode Command Line Tools: `xcode-select --install`
- Atualize Rust: `rustup update`

### Linux

- Use `docker-compose.yml` com `docker-compose.linux.yml` para passthrough da webcam (`/dev/video0`)
- Consulte `scripts/setup-ai-service.sh` para setup completo
