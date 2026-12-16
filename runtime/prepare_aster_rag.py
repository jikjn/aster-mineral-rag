from pathlib import Path
import csv,json,math
import numpy as np
import rasterio
from PIL import Image,ImageDraw,ImageFont
from rasterio.enums import Resampling

ROOT=Path(__file__).resolve().parents[1]
SOURCE=Path(__import__('os').environ.get('AI_MINING_ALLDATA_DIR',str(ROOT/'runtime/research/AllData'))).resolve()
DEST=ROOT/'runtime/research/aster-scenes'
INDEXES=('Ferric_Oxide_Content','AlOH_Group_Content','AlOH_Group_Composition','MgOH_Group_Content','Opaque_Index','Quartz_Index','Silica_Index')
LABELS={
'Ferric_Oxide_Content':('铁氧化物含量','高值表示该地表像元中铁氧化物光谱响应较强。',['iron oxide','铁氧化物','hematite','goethite','jarosite','铁帽']),
'AlOH_Group_Content':('铝羟基矿物组含量','响应含铝羟基矿物的光谱吸收强度。',['AlOH','aloh','白云母','伊利石','高岭石','alunite','kaolinite','muscovite','phyllic']),
'AlOH_Group_Composition':('铝羟基矿物组组成','按光谱吸收位置展示不同铝羟基矿物组的组成变化，不表示矿物总量。',['AlOH composition','AlOH组成','phengite','muscovite','kaolinite','white mica']),
'MgOH_Group_Content':('镁羟基矿物组含量','响应含镁、铁羟基矿物及部分碳酸盐的光谱特征。',['MgOH','mgoh','chlorite','epidote','蛇纹石','滑石','绿泥石','绿帘石']),
'Opaque_Index':('不透明矿物指数','突出磁铁矿等暗色、不透明表面矿物的光谱响应。',['opaque','magnetite','磁铁矿','锰氧化物','石墨','sulphides','硫化物']),
'Quartz_Index':('石英指数','辅助识别石英相对于其他硅酸盐的光谱差异。',['quartz','石英','石英脉','B11']),
'Silica_Index':('硅质指数','反映宽泛的二氧化硅光谱响应，包括石英、硅质岩及部分硅化露头。',['silica','silicification','quartz','silica index','硅质','硅化','石英']),
}
STOPS=np.array([[49,54,149],[69,117,180],[154,194,163],[242,220,115],[189,61,52]],dtype=np.uint8)
FONT_PATH=Path('C:/Windows/Fonts/msyh.ttc')

def get_font(size):
    try:return ImageFont.truetype(str(FONT_PATH),size)
    except OSError:return ImageFont.load_default(size=size)

def scene_catalog():
    scenes=[]
    for folder in sorted(SOURCE.glob('ASTER*')):
        if not folder.is_dir() or not folder.name[5:].isdigit():continue
        missing=[name for name in INDEXES if not (folder/(name+'.tiff')).is_file()]
        if missing:continue
        sample=folder/(INDEXES[0]+'.tiff')
        with rasterio.open(sample) as data:
            profile={'scene_id':folder.name,'width':data.width,'height':data.height,'crs':data.crs.to_string() if data.crs else None,
                     'bounds':[data.bounds.left,data.bounds.bottom,data.bounds.right,data.bounds.top],
                     'resolution_degrees':[data.res[0],data.res[1]],'nodata':data.nodata,
                     'bands':1,'scene_source':'Australian ASTER Geoscience Map of Australia, GeoTIFF scene indices.'}
        manifest=folder/'out/subscenes_manifest.csv'
        notes=[]
        if manifest.is_file():
            with manifest.open(encoding='utf-8-sig',newline='') as stream:
                rows=list(csv.DictReader(stream))
            notes=sorted(set(row.get('ground_truth','') for row in rows if row.get('ground_truth')))
            profile['subscene_count']=len(rows)
            profile['scene_notes']=notes[:3]
        occurrences=[]
        gold=folder/'GeoVIEW_Extract/Gold.csv'
        if gold.is_file():
            with gold.open(encoding='utf-8-sig',newline='') as stream:
                for row in csv.DictReader(stream):
                    try:lat,lon=float(row['LATITUDE']),float(row['LONGITUDE'])
                    except (ValueError,KeyError):continue
                    west,south,east,north=profile['bounds']
                    if west<=lon<=east and south<=lat<=north:
                        commodity=row.get('SITE_COMMO','')
                        if any(token in commodity.lower() for token in ('au','gold')):
                            occurrences.append({'name':row.get('SITE_TITLE','')[:90],'type':row.get('SITE_TYPE_',''),'stage':row.get('SITE_STAGE',''),
                                                'commodity':commodity[:80],'lat':lat,'lon':lon})
        types={}
        for occurrence in occurrences:types[occurrence['type']]=types.get(occurrence['type'],0)+1
        profile['gold_reference_records_count']=len(occurrences)
        profile['gold_reference_record_types']=types
        profile['gold_reference_examples']=occurrences[:8]
        profile['gold_reference_note']='为场景范围内 GeoVIEW 矿山、矿床、矿点与勘查目标的空间参照，不是逐像元金品位或独立预测验证。'
        layer_stats={}
        for layer in INDEXES:
            preview_dir=DEST/folder.name
            preview_dir.mkdir(parents=True,exist_ok=True)
            target=preview_dir/(layer+'.png')
            with rasterio.open(folder/(layer+'.tiff')) as raster:
                arr=raster.read(1,out_shape=(384,512),resampling=Resampling.average,masked=True)
                valid=np.asarray(arr.compressed(),dtype=np.float64)
                if not valid.size:continue
                finite=valid[np.isfinite(valid)]
                q02,q25,q50,q75,q98=np.quantile(finite,[.02,.25,.5,.75,.98])
                image_arr=np.asarray(arr,dtype=np.float64)
                scaled=np.clip((image_arr-q02)/(q98-q02 if q98>q02 else 1),0,1)
                idx=np.rint(scaled*4).astype(np.int16)
                rgb=STOPS[idx]
                mask=np.ma.getmaskarray(arr)|~np.isfinite(image_arr)
                rgb[mask]=[241,243,245]
                image=Image.fromarray(rgb).resize((512,384),Image.Resampling.NEAREST)
                draw=ImageDraw.Draw(image)
                title=LABELS[layer][0]+' · '+folder.name
                draw.rounded_rectangle((8,8,504,39),radius=5,fill=(255,255,255))
                draw.text((15,13),title,font=get_font(17),fill=(30,42,56))
                draw.rounded_rectangle((10,344,186,374),radius=4,fill=(255,255,255))
                draw.text((17,351),f'2–98% stretch · {q02:.3g}–{q98:.3g}',font=get_font(12),fill=(40,50,60))
                image.save(target,optimize=True)
                count=int(finite.size)
                stats={'name':LABELS[layer][0],'meaning':LABELS[layer][1],'keywords':LABELS[layer][2],
                       'valid_sample_count':count,'sampled_min':float(np.min(finite)),
                       'sampled_max':float(np.max(finite)),'p02':float(q02),'p50':float(q50),'p98':float(q98),
                       'preview':f'/aster-scenes/{folder.name}/{layer}.png',
                       'source_file':f'{folder.name}/{layer}.tiff',
                       'display_stretch':'为显示使用本图层2%–98%分位截断线性拉伸，原GeoTIFF和原始像元数值保持不变。'}
                layer_stats[layer]=stats
        profile['layers']=layer_stats
        scenes.append(profile)
    if not scenes:raise SystemExit('未发现完整 ASTER 场景，请检查 runtime/research/AllData 文件夹。')
    return scenes

DEST.mkdir(parents=True,exist_ok=True)
scenes=scene_catalog()
manifest={'version':1,'dataset':'Australian ASTER Geoscience Map of Australia','scenes':scenes}
(DEST/'catalog.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print('Generated scenes:',len(scenes),'preview images:',sum(len(scene['layers']) for scene in scenes))
for scene in scenes:
    print(scene['scene_id'],scene['width'],scene['height'],scene['crs'],'gold_ref=',scene['gold_reference_records_count'])
