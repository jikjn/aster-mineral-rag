# 同事对接说明

## 需要准备

- Windows 10/11 或 macOS/Linux
- Node.js 22.19 或更新的 22.x
- Python 3.10 或 3.12，且可安装 `rasterio`、`numpy`、`Pillow`
- 支持图像输入的 OpenAI 兼容模型服务。默认使用 DeepSeek 官方 API 的 `deepseek-flash`
- 本机使用者自己的 `AllData.zip` 和模型 API Key

## 本机安装

```powershell
git clone https://github.com/jikjn/aster-mineral-rag.git
cd aster-mineral-rag
Copy-Item .env.example .env
```

编辑 `.env`，由本机使用者填写：

```dotenv
# 本机使用者在本机填写，不提交此项的值
DEEPSEEK_API_KEY=
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-flash
PORT=3080
```

不要把 `.env` 发到聊天、邮件或 GitHub。把公开资料包解压到 `runtime/research/AllData`，再按 [DATA.md](DATA.md) 安装 Python 依赖并生成预览。随后启动：

```powershell
npm start
```

浏览器打开 `http://127.0.0.1:3080/`。`node server.mjs` 默认只绑定本机地址。

## HTTP 接口

### `GET /health`

```json
{"status":"ok","app":"aster-mineral-rag"}
```

### `GET /api/catalog`

返回场景范围、场景像元尺寸、七个可选图层说明和本机预览图 URL。接口不会返回原始栅格文件的磁盘绝对路径。

### `POST /api/chat`

请求示例：

```json
{
  "sceneId": "ASTER01",
  "layerIds": ["Ferric_Oxide_Content", "AlOH_Group_Content", "Silica_Index"],
  "question": "这几张图分别显示什么线索？与哪些金矿成矿理论有关？",
  "history": []
}
```

响应包含 `answer`、本次 `evidence.layers` 和 `evidence.sources`。服务端只接收场景 ID、允许的图层 ID、问题和短对话历史，再从本机读取图片。网页不能提交任意图片路径或模型 API Key。

## 如何扩充理论

在 `runtime/aster-model-knowledge.json` 中新增一个资料段，至少填写唯一 `id`、`title`、`keywords`、`text`、`caveat`、`source`、`url`。如果段落只适用于部分图层，再提供 `layers` 数组。概述需使用自己的话，保留来源链接与适用边界。

目前检索是图层对应加关键词匹配。若之后改为向量检索，需同时维护来源字段、文本段落与图层约束，避免理论被错误应用到不相关图层。

## 安全与协作约定

- 只在本机配置 `.env`，不要提交密钥。
- 不提交 `runtime/research/` 的原始数据、预览图或客户资料。
- 不把 GeoVIEW 位置记录描述成像元级验证标签。
- 不把模型解释宣传为矿体确认、品位估算或准确率指标。
- 需要远程多人访问时，先另行部署认证、访问控制和 TLS，不要直接改成公网监听。
