import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

const layerIds = [
  'Ferric_Oxide_Content', 'AlOH_Group_Content', 'AlOH_Group_Composition',
  'MgOH_Group_Content', 'Opaque_Index', 'Quartz_Index', 'Silica_Index',
]

export async function loadAsterCatalog(projectRoot) {
  const catalog = JSON.parse(await readFile(join(projectRoot, 'runtime', 'research', 'aster-scenes', 'catalog.json'), 'utf8'))
  return catalog
}

export async function publicAsterCatalog(projectRoot) {
  const catalog = await loadAsterCatalog(projectRoot)
  return {
    dataset: catalog.dataset,
    layer_options: Object.fromEntries(layerIds.map(id => {
      const layer = catalog.scenes.find(scene => scene.layers?.[id])?.layers[id]
      return [id, layer ? { name: layer.name, meaning: layer.meaning, preview: layer.preview } : undefined]
    }).filter(([, value]) => value !== undefined)),
    scenes: catalog.scenes.map(scene => ({
      scene_id: scene.scene_id, width: scene.width, height: scene.height, crs: scene.crs,
      bounds: scene.bounds, resolution_degrees: scene.resolution_degrees,
      gold_reference_records_count: scene.gold_reference_records_count,
      layers: Object.fromEntries(layerIds.flatMap(id => scene.layers?.[id] ? [[id, {
        name: scene.layers[id].name, meaning: scene.layers[id].meaning,
        preview: scene.layers[id].preview, source_file: scene.layers[id].source_file,
        p02: scene.layers[id].p02, p50: scene.layers[id].p50, p98: scene.layers[id].p98,
        display_stretch: scene.layers[id].display_stretch,
      }]] : [])),
    })),
    sources: [
      { title: 'Australian ASTER Geoscience Product Notes', url: 'https://geodownloads.dmp.wa.gov.au/downloads/geophysics/71088/Australian_ASTER_Geoscience_Product_Notes.pdf' },
      { title: 'USGS ASTER alteration mapping methods', url: 'https://pubs.usgs.gov/of/2013/1139/' },
      { title: 'USGS ASTER method validation', url: 'https://pubs.usgs.gov/publication/sim3190' },
      { title: 'USGS orogenic gold model', url: 'https://pubs.usgs.gov/publication/dr1198/full' },
      { title: 'USGS epithermal gold-silver model', url: 'https://pubs.usgs.gov/publication/sir20105070Q' },
      { title: 'Western Australia Mineral Systems Atlas', url: 'https://www.wa.gov.au/service/natural-resources/mineral-resources/access-the-mineral-systems-atlas' },
    ],
  }
}

function tokens(value) {
  return (String(value).toLowerCase().match(/[a-z0-9_]+|[\u3400-\u9fff]{2,}/g) ?? [])
    .filter(token => token.length > 1)
}

function rankDocument(document, query, selectedLayers) {
  const content = [document.title, document.text, document.caveat, ...(document.keywords ?? [])].join(' ')
  const words = new Set(tokens(content))
  const queryWords = tokens(query)
  let score = queryWords.reduce((total, word) => total + (words.has(word) ? 1 : 0), 0)
  if ((document.layers ?? []).some(layer => selectedLayers.includes(layer))) score += 30
  if (document.id === 'aster-product-types') score += 4
  if (/gold|金|Au|成矿|矿床|矿物系统/i.test(query) && /gold|矿床|成矿|mineral systems/i.test(document.title + document.text)) score += 8
  if (/gold|金|Au/i.test(query) && /^gold-(orogenic|epithermal)-model$/.test(document.id)) score += 14
  return score
}

export async function retrieveAsterEvidence({ projectRoot, sceneId, selectedLayers, question }) {
  const catalog = await loadAsterCatalog(projectRoot)
  if (!/^ASTER\d{2}$/.test(sceneId)) throw new Error('未找到所选 ASTER 场景。')
  const scene = catalog.scenes.find(item => item.scene_id === sceneId)
  if (!scene) throw new Error('本机影像资料中没有该场景。')
  if (!Array.isArray(selectedLayers) || selectedLayers.length < 1 || selectedLayers.length > 3
    || selectedLayers.some(id => !layerIds.includes(id) || !scene.layers?.[id])) {
    throw new Error('请选择 1–3 个本场景中存在的影像图层。')
  }
  const knowledge = JSON.parse(await readFile(join(projectRoot, 'runtime', 'aster-model-knowledge.json'), 'utf8'))
  const matching = knowledge.documents.map(document => ({ document, score: rankDocument(document, question, selectedLayers) }))
    .sort((a, b) => b.score - a.score)
  const selectedDocs = []
  for (const layer of selectedLayers) {
    const specific = matching.find(item => item.document.layers?.includes(layer))?.document
    if (specific && !selectedDocs.some(doc => doc.id === specific.id)) selectedDocs.push(specific)
  }
  for (const item of matching) {
    if (selectedDocs.length >= 6) break
    if (item.score > 0 && !selectedDocs.some(doc => doc.id === item.document.id)) selectedDocs.push(item.document)
  }
  if (/gold|金|Au|勘查|成矿/i.test(question)) {
    for (const model of matching.filter(item => /^gold-(orogenic|epithermal)-model$/.test(item.document.id))) {
      if (selectedDocs.length >= 7) break
      if (!selectedDocs.some(doc => doc.id === model.document.id)) selectedDocs.push(model.document)
    }
  }
  const layers = await Promise.all(selectedLayers.map(async id => {
    const definition = scene.layers[id]
    const path = join(projectRoot, 'runtime', 'research', 'aster-scenes', sceneId, id + '.png')
    const image = await readFile(path)
    return {
      id, name: definition.name, meaning: definition.meaning,
      preview: definition.preview, source_file: definition.source_file,
      display_stretch: definition.display_stretch,
      sampled_quantiles: { p02: definition.p02, p50: definition.p50, p98: definition.p98 },
      mime_type: 'image/png', data_url: 'data:image/png;base64,' + image.toString('base64'),
    }
  }))
  const publicLayers = layers.map(({ data_url, mime_type, ...layer }) => layer)
  const sourceRows = [...new Map(selectedDocs.map(doc => [doc.url, { title: doc.source, url: doc.url }])).values()]
  return {
    evidence: {
      scene_id: sceneId, scene_size: [scene.width, scene.height], crs: scene.crs,
      bounds: scene.bounds, resolution_degrees: scene.resolution_degrees,
      gold_reference_records_count: scene.gold_reference_records_count,
      layers: publicLayers, sources: sourceRows,
      gold_reference_note: scene.gold_reference_note,
    },
    prompt_context: {
      dataset: catalog.dataset, scene_id: sceneId, location_extent: scene.bounds,
      gold_reference_records_count: scene.gold_reference_records_count,
      selected_layers: publicLayers,
      retrieved_theory: selectedDocs.map(doc => ({ title: doc.title, text: doc.text, caveat: doc.caveat, source: doc.source, url: doc.url })),
      instruction: '结合附件的真实图像颜色分布和图例做视觉解读。检索到的矿床模型只能用于解释可能的成矿过程与可观察线索，不可据此断言该场景已确认属于某种矿床。引用理论时附上来源链接。区分图层反映的地表光谱特征与地下矿体。矿点记录是空间背景资料，不是像元级标签或独立验证。',
    },
    images: layers,
  }
}
