const sceneSelect = document.querySelector('#scene-select')
const sceneMeta = document.querySelector('#scene-meta')
const layerGrid = document.querySelector('#layer-grid')
const selectedCount = document.querySelector('#selected-count')
const sceneCount = document.querySelector('#scene-count')
const form = document.querySelector('#question-form')
const questionBox = document.querySelector('#question')
const sendButton = document.querySelector('#send-button')
const formStatus = document.querySelector('#form-status')
const conversation = document.querySelector('#conversation')

let catalog
let selectedLayers = ['Ferric_Oxide_Content', 'AlOH_Group_Content', 'Silica_Index']
let history = []
let busy = false

function imageUrl(path) { return path }

function updateSelectionBadge() {
  selectedCount.textContent = `已选 ${selectedLayers.length} 张`
  sendButton.disabled = busy || !catalog || selectedLayers.length === 0 || !questionBox.value.trim()
}

function getScene() { return catalog?.scenes.find(scene => scene.scene_id === sceneSelect.value) }

function renderScene() {
  const scene = getScene()
  if (!scene) return
  sceneMeta.textContent = `经度 ${scene.bounds[0].toFixed(3)}°–${scene.bounds[2].toFixed(3)}°，纬度 ${scene.bounds[1].toFixed(3)}°–${scene.bounds[3].toFixed(3)}°。场景内 GeoVIEW 金矿相关记录 ${scene.gold_reference_records_count.toLocaleString('zh-CN')} 条。`
  layerGrid.replaceChildren()
  for (const [id, layer] of Object.entries(scene.layers)) {
    const card = document.createElement('label')
    card.className = 'layer-card'
    const heading = document.createElement('span')
    heading.className = 'layer-title'
    const input = document.createElement('input')
    input.type = 'checkbox'
    input.checked = selectedLayers.includes(id)
    input.addEventListener('change', () => {
      if (input.checked && selectedLayers.length >= 3) {
        input.checked = false
        formStatus.textContent = '一次最多选三张图。'
        return
      }
      selectedLayers = input.checked ? [...selectedLayers, id] : selectedLayers.filter(item => item !== id)
      card.dataset.selected = String(input.checked)
      updateSelectionBadge()
      formStatus.textContent = '提交问题时会把所选缩略图与检索到的理论资料一起交给模型。'
    })
    const strong = document.createElement('strong')
    strong.textContent = layer.name
    heading.append(input, strong)
    const image = document.createElement('img')
    image.src = imageUrl(layer.preview)
    image.alt = `${scene.scene_id} ${layer.name} 图层预览`
    image.loading = 'lazy'
    const meaning = document.createElement('span')
    meaning.className = 'layer-meaning'
    meaning.textContent = layer.meaning
    const filename = document.createElement('small')
    filename.textContent = layer.source_file
    card.append(heading, image, meaning, filename)
    card.dataset.selected = String(input.checked)
    layerGrid.append(card)
  }
  updateSelectionBadge()
}

function addMessage(role, text, evidence) {
  const article = document.createElement('article')
  article.className = `message ${role}`
  const label = document.createElement('strong')
  label.textContent = role === 'user' ? '你' : '影像解读'
  const body = document.createElement('div')
  body.className = 'message-text'
  body.textContent = text
  article.append(label, body)
  if (evidence) {
    const refs = document.createElement('details')
    refs.className = 'evidence-details'
    const summary = document.createElement('summary')
    summary.textContent = `本次影像和理论来源 · ${evidence.layers.length} 张图`
    const gallery = document.createElement('div')
    gallery.className = 'evidence-gallery'
    for (const layer of evidence.layers) {
      const figure = document.createElement('figure')
      const image = document.createElement('img')
      image.src = imageUrl(layer.preview)
      image.alt = layer.name
      const caption = document.createElement('figcaption')
      caption.textContent = `${layer.name}。${layer.meaning}`
      figure.append(image, caption)
      gallery.append(figure)
    }
    const sources = document.createElement('ul')
    for (const source of evidence.sources) {
      const li = document.createElement('li')
      const link = document.createElement('a')
      link.href = source.url
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      link.textContent = source.title
      li.append(link)
      sources.append(li)
    }
    refs.append(summary, gallery, sources)
    article.append(refs)
  }
  conversation.querySelector('.empty-state')?.remove()
  conversation.append(article)
  article.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
}

async function loadCatalog() {
  try {
    const response = await fetch('/api/catalog')
    const value = await response.json()
    if (!response.ok) throw new Error(value.error || '本机数据目录不可用。')
    catalog = value
    sceneCount.textContent = `${catalog.scenes.length} 个场景 · ${Object.keys(catalog.layer_options).length} 类图层`
    sceneSelect.replaceChildren(...catalog.scenes.map(scene => {
      const option = document.createElement('option')
      option.value = scene.scene_id
      option.textContent = `${scene.scene_id} · ${scene.width.toLocaleString('zh-CN')} × ${scene.height.toLocaleString('zh-CN')}`
      return option
    }))
    sceneSelect.value = catalog.scenes.some(scene => scene.scene_id === 'ASTER01') ? 'ASTER01' : catalog.scenes[0].scene_id
    sceneSelect.disabled = false
    renderScene()
  } catch (error) {
    sceneCount.textContent = '数据待准备'
    sceneMeta.textContent = error.message
    formStatus.textContent = '先按 docs/DATA.md 准备 AllData 场景。'
  }
}

sceneSelect.addEventListener('change', () => {
  const scene = getScene()
  selectedLayers = selectedLayers.filter(id => scene?.layers[id])
  if (!selectedLayers.length) selectedLayers = Object.keys(scene?.layers ?? {}).slice(0, 3)
  renderScene()
})
questionBox.addEventListener('input', updateSelectionBadge)

form.addEventListener('submit', async event => {
  event.preventDefault()
  if (busy) return
  const question = questionBox.value.trim()
  const scene = getScene()
  if (!question || !scene || !selectedLayers.length) return
  addMessage('user', question)
  questionBox.value = ''
  busy = true
  updateSelectionBadge()
  formStatus.textContent = '正在查找相关理论并分析所选影像…'
  try {
    const response = await fetch('/api/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, sceneId: scene.scene_id, layerIds: selectedLayers, history }),
    })
    const result = await response.json()
    if (!response.ok) throw new Error(result.error || '本次请求未完成。')
    addMessage('assistant', result.answer, result.evidence)
    history = [...history, { role: 'user', content: question }, { role: 'assistant', content: result.answer }].slice(-8)
    formStatus.textContent = '答复已完成，可继续追问。'
  } catch (error) {
    addMessage('assistant', error.message)
    formStatus.textContent = '可以检查设置后重试。'
  } finally {
    busy = false
    updateSelectionBadge()
    questionBox.focus()
  }
})

void loadCatalog()
