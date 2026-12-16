# ASTER 数据准备

## 输入资料

需要用户提供的公开资料包 `AllData.zip`。压缩包中应有 `ASTER00` 至 `ASTER08` 等场景，每个场景应包含以下七个单波段 GeoTIFF 文件：

- `Ferric_Oxide_Content.tiff`
- `AlOH_Group_Content.tiff`
- `AlOH_Group_Composition.tiff`
- `MgOH_Group_Content.tiff`
- `Opaque_Index.tiff`
- `Quartz_Index.tiff`
- `Silica_Index.tiff`

压缩包还可包含 `GeoVIEW_Extract/Gold.csv` 位置记录。该表仅作为背景位置参照，不作为像元级验证标签。

## 解压与生成预览

1. 在项目根目录创建 `runtime/research/AllData`。
2. 将 `AllData.zip` 解压到该文件夹。解压后应能看到 `runtime/research/AllData/ASTER00` 等场景目录，而不是再多一层同名文件夹。
3. 确认 Python 环境具有 `rasterio`、`numpy`、`Pillow`。例如 `py -3.12 -m pip install rasterio numpy pillow`。
4. 在项目根目录运行 `py -3.12 runtime/prepare_aster_rag.py`。
5. 看到生成场景和预览图数量后，启动网页并确认场景下拉菜单与图层预览正常。

脚本会在 `runtime/research/aster-scenes` 生成场景目录索引和 512 × 384 的缩略图。不会修改原始 GeoTIFF。重复运行会重建缩略图。

## 图层意义

图层值是 ASTER 光谱响应指标，页面颜色采用各自分布的显示拉伸。

| 图层 | 通俗解释 |
| --- | --- |
| Ferric Oxide Content | 地表三价铁氧化物的光谱响应，例如赤铁矿、针铁矿。 |
| AlOH Group Content | 含铝羟基矿物组的吸收响应，可见于部分黏土和白云母类矿物。 |
| AlOH Group Composition | 含铝羟基矿物组的相对组成变化，不表示矿物总量。 |
| MgOH Group Content | 含镁、铁羟基矿物及部分碳酸盐的光谱响应。 |
| Opaque Index | 磁铁矿等不透明表面矿物的光谱指数响应。 |
| Quartz Index | 石英相对于其他硅酸盐的光谱差异线索。 |
| Silica Index | 宽泛硅质光谱响应，可涉及石英、硅质岩或硅化露头。 |

不同图层受植被、风化、表层覆盖、粒度、云和阴影等因素影响。图层高值不能直接当成矿物含量、金品位、矿体或成矿概率。
