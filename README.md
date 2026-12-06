# 看山伴老 · PC 双屏演示版

在一台电脑上，左侧长辈用大字卡片点节目、聊往事，右侧家人接收故事、简报与求助。先打开同目录的《交付手册.html》查看三分钟脚本、逐项验收及待补表。

## 聊天和选曲

说“鸡蛋羹怎么做”，接着说“我只有两个鸡蛋呢”。默认由随包的本地模型回答，能结合最近六轮对话。可用语音或打字，也能点“说简单点”“再举个例子”。说“换个话题”可以重新开始。点“一起猜谜”后可猜答案、要提示、揭晓或换题。

点“点歌听曲”按曲名、演奏者筛选或说“播放阳关三叠”。说“暂停”“继续播放”“下一首”可控制节目。音乐库有古琴、评弹、管乐和人声合奏等八段公开录音。“添加电脑里的歌”支持本机 MP3、M4A、WAV、OGG、FLAC，每个文件最多 64 MB。按文件名点播，导入记录随本机数据保留。没收录的曲目可以点链接去 QQ 音乐搜索。曲目授权与来源见《资料/录音与模型来源.md》。

## 从 GitHub 获取

仓库包含源码、预构建前端和演示素材。克隆后请按「从源码启动」安装 Python 依赖并运行。双击启动脚本需搭配原交付包中的 runtime；使用离线问答可复制原交付包中的 runtime/intelligence，模型和推理程序的来源见《资料/录音与模型来源.md》。本地数据库在首次运行时自动创建。

## 直接运行

1. 将完整运行包解压至可写目录。Windows 用户可选简短的本地路径，例如 `C:\Kanshan`。
2. Windows 运行 `启动 Windows.cmd`。Apple 芯片 Mac 运行 `启动 Mac.command`。浏览器自动打开 `http://127.0.0.1:8765`，保留启动窗口。双击第二次会打开已运行的陪伴室。
3. 如浏览器没有自动打开，可手动访问上面的网址。按 Ctrl+C 停止服务。关闭网页会保留本机记录。右上角“演示与设置”可打开关怀、用药提醒、免打扰、朗读及个人导出。
4. 完整运行包附 Windows x64 和 Mac arm64 运行环境。源码包附已构建前端。源码运行本地问答时，从完整包复制 runtime/intelligence 到同一位置，或配置下述兼容云服务。Intel Mac 和其他系统可使用 Python 源码入口。麦克风可用性取决于浏览器权限、系统语言服务与网络。离线舞台可直接打字。

## 从源码启动

使用 Python 3.12。在根目录创建并激活虚拟环境后，以下两条命令分别用于启动后端、启动带热更新的前端。开发前端需要 Node 22.12+ 和 npm，两个命令在不同终端执行。预编译界面随第一条命令可用。

```sh
python -m pip install -r backend/requirements.txt && python run.py
```

```sh
cd frontend && npm ci && npm run dev
```

Vite 在控制台打印开发地址，代理本机 8765 端口的 API 与 WebSocket。重新构建请在 frontend 下执行 `npm run build`。打包版 Mac 入口同样加载根目录的 backend 源码与 frontend/dist。修改前端后需重新构建。

### 使用 VoxCPM2 朗读

在独立的 Python 环境里安装 [VoxCPM2 官方运行库](https://github.com/OpenBMB/VoxCPM#quick-start) 和 `fastapi`、`uvicorn`。运行语音服务的机器需要下载约 5 GB 的模型。模型采用 Apache 2.0 许可证，本地运行无需 API Key。[模型卡与下载](https://huggingface.co/openbmb/VoxCPM2)

```sh
python -m pip install voxcpm==2.0.3 safetensors==0.8.0 fastapi uvicorn
hf download openbmb/VoxCPM2 config.json model.safetensors audiovae.pth tokenizer.json tokenizer_config.json special_tokens_map.json tokenization_voxcpm2.py --revision 7936080b41163874f38610f46f438e2c0757f9fd --local-dir ../models/VoxCPM2
python backend/voxcpm_server.py --model ../models/VoxCPM2
```

把 `SPEECH_SERVICE_URL=http://127.0.0.1:9880/synthesize` 加到仓库根目录的 `.env`，再启动 Agent。浏览器通过 Agent 的 `POST /api/speech` 播放聊天回复和故事朗读。默认提示使用平静、连读自然、略慢的普通话男声。可用 `--style` 修改声音描述，或用 `--reference-audio` 指定自己录制或获授权的音频。

若启动语音服务时设置了环境变量 `VOXCPM_TOKEN`，Agent 的 `.env` 需把同一个值填入 `SPEECH_SERVICE_TOKEN`。

组委会若通过一条网页链接访问，模型和语音服务只需部署在 Agent 后端所在的机器上。公开部署另需配置 Agent 的访问控制、网络入口和容量测试。当前源码启动命令用于本机演示。

### 使用本地 CosyVoice 3 朗读

按 [CosyVoice 官方安装文档](https://github.com/QwenAudio/CosyVoice#install) 准备独立的推理环境。每台运行语音服务的电脑可用官方 `hf` 命令下载 [Fun-CosyVoice3-0.5B-2512](https://huggingface.co/FunAudioLLM/Fun-CosyVoice3-0.5B-2512) 的推理文件，约 5.4 GB。在本仓库根目录执行：

```sh
hf download FunAudioLLM/Fun-CosyVoice3-0.5B-2512 --revision 29e01c4e8d000f4bcd70751be16fa94bf3d85a18 --local-dir ../models/Fun-CosyVoice3-0.5B-2512 --include cosyvoice3.yaml campplus.onnx flow.pt hift.pt llm.pt speech_tokenizer_v3.onnx "CosyVoice-BlankEN/*"
```

用 CosyVoice 环境里的 Python，从本仓库根目录启动语音服务：

```sh
python backend/cosyvoice_server.py --repo /path/to/CosyVoice --model ../models/Fun-CosyVoice3-0.5B-2512
```

这两种合成服务使用同一个接口，可按需启动其中一个。旧配置 `COSYVOICE_URL` 在没有设置 `SPEECH_SERVICE_URL` 时仍有效。长辈端回复和故事朗读由配置的语音服务合成，服务未配置或不可用时由浏览器朗读。模型权重存放在 Git 仓库外。

语音服务默认以 `0.85` 倍速使用官方示例音色。可以在启动命令末尾加 `--speed 0.75` 进一步放慢。要更换音色，在启动命令末尾加 `--reference-audio "我的参考音频.wav" --reference-text "参考音频里说的原话。"`，然后重启语音服务。请使用自己录制或获授权的参考音频。更换参考音频可以继续使用已下载的同一份模型权重。

## 模型和本机数据

完整包内置 Qwen3-4B-Instruct-2507 量化权重，首次自由提问时自动加载，与应用一起退出。模型用于一般问答和接续对话，天气和新闻没有实时数据。接入自选的 OpenAI-compatible Chat Completions 服务时，将根目录的 `.env.example` 复制为 `.env`，填写 `LLM_API_KEY`、`LLM_BASE_URL`、`LLM_MODEL` 后重启。接口需支持 tools 与 tool_calls。主动配置云模型后，当前输入、最近六轮可分享的对话和最多三条已分享偏好可发送至所选服务。保密话题走本地处理。请求故障时可使用随包模型。

`IDLE_SECONDS` 默认为 900，可在 .env 中修改，最小 5 秒。免打扰设置持久化。正在听写或播放、处理对话、存在未确认提醒或进行中的求助时，后台问候会等待。用药提醒由演示按钮触发，表示当事人已确认这条提醒。它不证明已服药。

数据库首次运行时在 `data/companion.sqlite3` 创建。记录含老人原话与整理文本，保存在本机目录。需备份时先停止服务，再复制 data 文件夹。单机双屏共用系统账户，适合演示。老人端可导出全部，家人端导出已分享记录并省略健康原话。“别告诉孩子”保留在个人档案，“不要保存”跳过本次故事和记忆写入。重置演示会清除陪伴记录、会话上下文和演示设置，导入的个人歌曲保留在 data/music。

服务绑定 127.0.0.1。环境变量 `KANSHAN_PORT` 可更改端口，`KANSHAN_DB` 可指定独立测试库，`KANSHAN_ROOT` 可指定项目根目录。导出和家庭视图属于同一台演示机器，不具备跨账号访问隔离。

## 接口与源码导航

| 入口 | 作用 |
| --- | --- |
| WS /ws/elder、/ws/child | 长辈端和家人端各开一条连接，初次连接或重连时回放当前状态 |
| POST /api/demo/trigger_proactive | 无打扰条件满足时，端茶问候并显示文娱菜单 |
| POST /api/demo/trigger_reminder | 发送提醒或返回当前待确认提醒 |
| GET /api/export/memories | 下载 Markdown。format 可选 md 或 json，scope 可选 elder 或 family |
| POST /api/demo/reset | 仅接受 JSON 对象 {"confirm":"RESET"} |
| GET /api/status、/docs | 运行状态、后端接口说明 |

`backend/fast_track.py` 管理十个高危词、求助事件和状态。家人浏览器收到并呈现告警后回发 SOS_RECEIPT，点击接手后回发 SOS_ACK，点击处理完毕后回发 SOS_RESOLVE。它们驱动 SENT → DELIVERED → ACKNOWLEDGED → RESOLVED。断网时不会误报送达。危急输入先经过快轨，进行中的模型请求即使稍后返回，也不能覆盖求助屏。

`backend/agent_core.py` 包含五个工具的 JSON Schema、本地路由、兼容模型调用与工具回传。工具按输入执行操作，共享故事以外的健康线索仅推送简短的关怀建议。只有带来源的命中条目才显示科普结论，未匹配内容标为待核实。

`backend/mock_data/` 保存节目索引与三条科普记录。替换节目时把授权文件放入 `frontend/public/media/`，在 media_catalog.json 填类别、标题、来源及 URL，然后重建前端。两段戏曲风影画是原创器乐，两个评书片段为原创短故事朗读。

`frontend/src/components/` 含老人端、家庭端、播放器、演示控制台及原创北极狐 SVG。语音识别缓冲逻辑位于 `frontend/src/hooks/useVoice.js`，静默阈值 1800 毫秒。朗读入口位于 `frontend/src/speech.js`，浏览器朗读时速率为 0.85。系统听写服务的字准率及其自身断句方式须在目标设备评估。

## 复验

在安装后端依赖的 Python 3.12 环境中执行 `python tests/acceptance.py`。脚本自行分配本地端口，建立临时数据库，并启动用于验证五个工具的本地协议模拟服务。测试结束自动关闭。输入样例仅用于复验。

`tests/browser.cjs` 使用 Playwright。在隔离的测试服务上设置 KANSHAN_QA_URL，并提供 playwright 模块与 Chrome 浏览器后用 Node 执行。可用 PLAYWRIGHT_MODULE 和 CHROME_BIN 指定本机位置。该脚本会写入路演样例。它通过浏览器听写事件模拟验证 1.8 秒等待，并在真实浏览器中播放音视频，不测真人发音。


运行 python tests/smart_conversation.py 可在完整包中复验真实模型的多轮问答、录音点播、提醒期间聊天及求助抢占。
