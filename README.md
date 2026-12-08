# api-clima-rs.github.io

![Visitors](https://api.visitorbadge.io/api/visitors?path=https://github.com/api-meu-rs/api-meu-rs.github.io&countColor=%232ea44f)

API de leitura para agregacao de outras apis publicas com dados abertos, foco em clima.

**Aplicativo online:** <https://api-clima-rs.github.io/pages/index.html>

Aplicativo climático (front end) para os **496 municípios do Rio Grande do Sul**, construído
inteiramente sobre o agregador de APIs abertas — **nenhuma chave de API é necessária**.

![Aplicativo Clima RS — Porto Alegre](docs/app-clima-rs.png)

*Captura de tela do aplicativo em `pages/index.html?city=Porto Alegre`.*

- CLIMA-RS
- ANA
- INPE-CPTEC
- MONITORAR-MMA
- CEMADEN
- MARINHA-PAM
- IOC-NIVEL-MAR
- OPENMETEO (previsão, ar, solo/agro, mar, enchentes, ensemble, visibilidade/pressão, pólen)
- WHERETHEISS
- NASA-CNEOS
- MET-NORWAY
- NASA-POWER
- 7TIMER
- WTTR.IN
- OPENSTREETMAP
- OPENTOPODATA
- SUNRISE-SUNSET

Fontes regionais/RS repetidas em todos os municípios: **Defesa Civil RS** (mapa
hidrometeorológico, endpoint GraphQL e documentação), **avisos INMET** (RSS nacional) e
**alertas INMET no RS** via RadarMeteorológico. A API GraphQL da Defesa Civil aceita
somente consultas `POST` com o texto definido na documentação oficial.

As fontes **SEMA/FEPAM** (qualidade do ar, água, balneabilidade, bacia e enchente)
e **Climabr** também são repetidas por município; as consultas ArcGIS usam as
coordenadas ou o código IBGE de cada cidade.

As fontes nacionais **CPTEC/INPE** (previsão de 7 dias por município e ondas nos
municípios litorâneos), **MonitorAr/MMA** (qualidade do ar por coordenada),
**CEMADEN** (alertas de desastres e pluviômetros do RS) e **Marinha/PAM** (tábuas
de marés) também são abertas e sem chave. Os links do CEMADEN e da Marinha são
estaduais/nacionais e se repetem em todos os municípios.

O nível do mar em tempo quase real é exposto pela rede IOC/UNESCO Sea Level
Station Monitoring Facility (sem chave). Cada município recebe a estação RS mais
próxima (`rig2` Rio Grande, `sjno` São José do Norte ou `trai` Tramandaí).

Também são incluídas, por município (lat/lon) e sem chave, as variáveis de
visibilidade e pressão atmosférica do Open-Meteo, além do endpoint de pólen do
Open-Meteo (cobertura de pólen principalmente na Europa; no RS os valores podem
vir nulos). Links globais (repetidos em todos os municípios): posição da ISS em
tempo real (Where the ISS at?) e bólidos/meteoros (NASA/JPL CNEOS Fireball API).

## Aplicativo

Acesse pela web: <https://api-clima-rs.github.io/pages/index.html>

```bash
https://api-clima-rs.github.io/pages/index.html
```

Recursos:

- busca de municípios com autocompletar (tolerante a acentos) e geolocalização;
- tempo atual, sensação térmica, umidade, vento, chuva e índice UV;
- previsão de 7 dias e gráfico de probabilidade de chuva para 24 h;
- qualidade do ar (European AQI, PM2,5, PM10, O₃, NO₂, CO);
- nascer/pôr do sol com duração do dia;
- altitude, relevo e cotas de rios (ANA);
- grade com todas as URLs abertas do agregador, agrupadas por provedor;
- painel JSON do município (`?city=` ou botão **Ver JSON**).

## API / saída JSON

- Aplicativo: <https://api-clima-rs.github.io/pages/index.html?city=Porto%20Alegre>
- JSON puro: <https://api-clima-rs.github.io/pages/raw.html?city=Porto%20Alegre>

```bash
https://api-clima-rs.github.io/pages/index.html?city=Porto Alegre
https://api-clima-rs.github.io/pages/raw.html?city=Porto Alegre
```

Exemplo Response:
```json 
{
  "cid": "2a47c6db-4b90-4d16-87b6-bd82bc26ec2b",
  "atr_ibge_nome_cidade": "Porto Alegre",
  "atr_ibge_nome_oficial_cidade": "Porto Alegre",
  "atr_openstreetmap_nome_cidade": "Porto Alegre",
  "atr_ibge_codigo_cidade": "4314902",
  "atr_cidade_lat": "-30.03283",
  "atr_cidade_lon": "-51.23019",
  "url_ibge_cidade": "https://www.ibge.gov.br/cidades-e-estados?c=4314902",
  "url_clima_rs_v1_ana_cotas": "https://clima.rs.gov.br/climars/api/v1/ana/cotas/municipio/4314902?limite=5",
  "url_simagro_current": "https://clima.rs.gov.br/climars/api/v1/simagro/current/($codigo)",
  "url_clima_rs_v1_simagro_forecast": "https://clima.rs.gov.br/climars/api/v1/simagro/forecast/4314902",
  "url_simagro_forecast_detailed": "https://clima.rs.gov.br/climars/api/v1/simagro/forecast/4314902/detailed",
  "url_openstreetmap_v1_nominatim": "https://nominatim.openstreetmap.org/search?q=Porto Alegre,RS,Brasil&format=json&limit=1",
  "url_noise_omi": "https://noise-omi.org/api/noise?lat=-30.03283&lon=-51.23019",
  "url_overpass_hospitais_10km": "https://overpass-api.de/api/interpreter?data=[out:json];node[\"amenity\"=\"hospital\"](around:10000,-30.03283,-51.23019);out 10;",
  "url_overpass_farmacias_10km": "https://overpass-api.de/api/interpreter?data=[out:json];node[\"amenity\"=\"pharmacy\"](around:10000,-30.03283,-51.23019);out 10;",
  "url_overpass_trafego": "https://overpass-api.de/api/interpreter?data=[out:json];node[\"amenity\"=\"traffic_signals\"](around:5000,-30.03283,-51.23019);out 50;",
  "url_overpass_lixo": "https://overpass-api.de/api/interpreter?data=[out:json];node[\"amenity\"=\"recycling\"](around:10000,-30.03283,-51.23019);out 20;",
  "url_openmeteo_clima_atual": "https://api.open-meteo.com/v1/forecast?latitude=-30.03283&longitude=-51.23019¤t=temperature_2m,relative_humidity_2m,apparent_temperature,rain,wind_speed_10m,wind_direction_10m,uv_index&hourly=precipitation_probability&timezone=America%2FSao_Paulo&forecast_days=1",
  "url_openmeteo_previsao_7d": "https://api.open-meteo.com/v1/forecast?latitude=-30.03283&longitude=-51.23019&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max&timezone=America%2FSao_Paulo",
  "url_openmeteo_qualidade_ar": "https://air-quality-api.open-meteo.com/v1/air-quality?latitude=-30.03283&longitude=-51.23019¤t=pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,ozone,european_aqi",
  "url_openmeteo_solo": "https://api.open-meteo.com/v1/forecast?latitude=-30.03283&longitude=-51.23019¤t=soil_temperature_0cm,soil_moisture_0_1cm&timezone=America%2FSao_Paulo",
  "url_openmeteo_radiacao": "https://api.open-meteo.com/v1/forecast?latitude=-30.03283&longitude=-51.23019¤t=shortwave_radiation,direct_radiation&hourly=global_tilted_irradiance&timezone=America%2FSao_Paulo&forecast_days=1",
  "url_openmeteo_agro": "https://api.open-meteo.com/v1/forecast?latitude=-30.03283&longitude=-51.23019&daily=et0_fao_evapotranspiration&timezone=America%2FSao_Paulo",
  "url_openmeteo_solar": "https://api.open-meteo.com/v1/forecast?latitude=-30.03283&longitude=-51.23019&hourly=global_tilted_irradiance&timezone=America%2FSao_Paulo",
  "url_openmeteo_marine": "https://marine-api.open-meteo.com/v1/marine?latitude=-30.03283&longitude=-51.23019¤t=wave_height",
  "url_opentopodata": "https://api.opentopodata.org/v1/srtm90m?locations=-30.03283,-51.23019",
  "url_obis_marinha": "https://api.obis.org/v3/occurrence?scientificname=&geometry=POINT(-51.23019%20-30.03283)",
  "url_nasa_eonet": "https://eonet.gsfc.nasa.gov/api/v3/events?status=open&bbox=-51.23019,-30.03283,-51.23019,-30.03283",
  "url_purpleair": "https://api.purpleair.com/v1/sensors?fields=name,pm2.5&nwlng=-51.23019&selng=-51.23019&nwat_lat=-30.03283&seat_lat=-30.03283",
  "url_reliefweb": "https://api.reliefweb.int/v1/disasters?appname=metaai&filter[location][lat]=-30.03283&filter[location][lon]=-51.23019&filter[location][radius]=100",
  "url_sunrise_sunset": "https://api.sunrise-sunset.org/json?lat=-30.03283&lng=-51.23019&formatted=0",
  "url_ana_hidro": "https://www.snirh.gov.br/hidroweb/estacoes?municipio=Porto Alegre",
  "url_cptec_inpe_queimadas": "https://dataserver-coids.inpe.br/queimadas/queimadas/focos/csv/diario/Brasil/",
  "url_cptec_inpe_previsao": "https://servicos.cptec.inpe.br/XML/cidade/7dias/237/previsao.xml",
  "url_monitorar_ar": "https://monitorar-backend.mma.gov.br/v1/estacao/proximas?lat=-30.03283&lng=-51.23019",
  "url_cemaden_alertas": "https://painelalertas.cemaden.gov.br/wsAlertas2",
  "url_cemaden_chuva_rs": "https://resources.cemaden.gov.br/graficos/interativo/getJson2.php?uf=RS",
  "url_marinha_mares": "https://pam.marinha.mil.br/#tabua-mares",
  "url_ioc_nivel_mar": "http://www.ioc-sealevelmonitoring.org/service.php?query=data&code=trai&format=json",
  "url_openmeteo_visibilidade_pressao": "https://api.open-meteo.com/v1/forecast?latitude=-30.03283&longitude=-51.23019&hourly=visibility,surface_pressure,pressure_msl&current=visibility,surface_pressure,pressure_msl&forecast_days=2&timezone=auto",
  "url_openmeteo_polen": "https://air-quality-api.open-meteo.com/v1/air-quality?latitude=-30.03283&longitude=-51.23019&hourly=alder_pollen,birch_pollen,grass_pollen,mugwort_pollen,olive_pollen,ragweed_pollen&forecast_days=3&timezone=auto",
  "url_iss_posicao": "https://api.wheretheiss.at/v1/satellites/25544",
  "url_nasa_fireballs": "https://ssd-api.jpl.nasa.gov/fireball.api?limit=20",
  "url_inmet_previsao": "https://apiprevmet3.inmet.gov.br/previsao/4314902",
  "url_inmet_avisos_rss": "https://apiprevmet3.inmet.gov.br/avisos/rss",
  "url_radarmeteorologico_alertas": "https://radarmeteorologico.com.br/api/v1/alertas?uf=RS",
  "url_defesa_civil_rs_mapa": "https://redehidrometeorologica.defesacivil.rs.gov.br/Mapa",
  "url_defesa_civil_rs_api": "https://redehidrometeorologica.defesacivil.rs.gov.br/graphql",
  "url_defesa_civil_rs_docs": "https://sistemas.defesacivil.rs.gov.br/api-redehidrometeorologica",
  "url_sema_qualidade_ar": "https://hsig.sema.rs.gov.br/arcgis/rest/services/Services/Estacoes_Qualidade__Ar/FeatureServer/29/query?where=1%3D1&geometry=-51.23019%2C-30.03283&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&distance=30000&units=esriSRUnit_Meter&outFields=*&returnGeometry=false&f=json",
  "url_sema_rede_agua": "https://hsig.sema.rs.gov.br/arcgis/rest/services/Services/Rede_Basica_agua/FeatureServer/26/query?where=cod_ibge%3D%274314902%27&outFields=*&returnGeometry=false&f=json",
  "url_sema_balneabilidade": "https://hsig.sema.rs.gov.br/arcgis/rest/services/Services/Pontos_de_Balneabilidade/FeatureServer/25/query?where=1%3D1&geometry=-51.23019%2C-30.03283&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&distance=30000&units=esriSRUnit_Meter&outFields=*&returnGeometry=false&f=json",
  "url_sema_bacia_hidrografica": "https://hsig.sema.rs.gov.br/arcgis/rest/services/Services/Bacias_Hidrograficas/FeatureServer/6/query?where=1%3D1&geometry=-51.23019%2C-30.03283&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=*&returnGeometry=false&f=json",
  "url_sema_enchente_2024": "https://hsig.sema.rs.gov.br/arcgis/rest/services/Services/ADA_Evento_2024/FeatureServer/53/query?where=cd_mun%3D4314902&outFields=*&returnGeometry=false&f=json",
  "url_climabr": "https://climabr.app/api/rs/porto-alegre.json",
  "url_global_flood_db": "https://globalfloods.jrc.ec.europa.eu/apps/gf4s/?lon=-51.23019&lat=-30.03283",
  "url_inaturalist": "https://api.inaturalist.org/v1/observations?nelat=-30.03283&nelng=-51.23019&swlat=-30.03283&swlng=-51.23019",
  "url_usgs_terremotos_300km": "https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&latitude=-30.03283&longitude=-51.23019&maxradiuskm=300",
  "url_open_elevation": "https://api.open-elevation.com/api/v1/lookup?locations=-30.03283,-51.23019",
  "url_gbif_biodiversidade": "https://api.gbif.org/v1/occurrence/search?decimalLatitude=-30.03283&decimalLongitude=-51.23019&radius=100000",
  "url_ibge_bdg": "https://servicodados.ibge.gov.br/api/v1/bdg/municipio/4314902/estacoes",
  "url_ibge_loc": "https://servicodados.ibge.gov.br/api/v1/localidades/municipios/4314902",
  "url_ibge_bng": "https://servicodados.ibge.gov.br/api/v1/bngb/municipio/4314902/nomesgeograficos"
}
```

## Estrutura

```text
api/controller/cities/v1/ct.js   controlador (cache + getDataTo/ClimaRS)
api/repository/data/cities.json  base dos 496 municípios do RS
pages/index.html                 aplicativo climático (PWA instalável)
pages/raw.html                   saída JSON pura
pages/manifest.webmanifest       manifesto PWA
pages/sw.js                      service worker (cache offline do app shell)
pages/assets/app.css             folha de estilos
pages/assets/app.js              lógica do aplicativo
pages/assets/icon-192.png        ícone do app (192px)
pages/assets/icon-512.png        ícone do app (512px)
```

## Instalação como app (PWA)

Abra <https://api-clima-rs.github.io/pages/index.html> no Chrome/Edge e clique em **Instalar app**
(ou use o menu do navegador → *Instalar Clima RS*). O aplicativo passa a abrir em janela própria e
funciona offline para a interface, cacheando o app shell via service worker.

## Limitação de CORS (natureza estática)

O aplicativo é **100% estático** (GitHub Pages), sem servidor próprio. Por isso, algumas fontes
de dados não respondem diretamente ao navegador:

- O WAF do **clima.rs.gov.br** aplica uma **allowlist de origens**: só libera requisições cujo
  `Origin` pertença ao domínio do próprio app (front/back deles). Qualquer origem de terceiro
  (como `api-clima-rs.github.io`) recebe `403`, sem o header `Access-Control-Allow-Origin`.
- Como o navegador sempre envia `Origin` em requisições cross-origin, o card de níveis de rios
  não consegue ler o JSON diretamente.
- Contorno aplicado: o card tenta a origem direta e, se falhar, usa **proxies CORS públicos**
  em cadeia (allorigins, codetabs, corsproxy) para obter os dados.

Observação: por ser estático, o app depende de serviços de terceiros (proxies) para fontes sem
CORS liberado, o que pode introduzir latência ou indisponibilidade ocasional.

## Desenvolvimento local

```bash
python -m http.server 8765
# http://127.0.0.1:8765/pages/index.html?city=Porto Alegre
```