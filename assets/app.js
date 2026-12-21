/* =============================================================================
 * Clima RS — frontend do agregador de APIs climáticas de acesso aberto
 * Municípios do Rio Grande do Sul · dados abertos · sem chave de API
 * ========================================================================== */
(function () {
  'use strict';

  var DATA_URL = 'https://raw.githubusercontent.com/api-clima-rs/api-clima-rs.github.io/refs/heads/main/api/repository/data/cities.json';
  var QUICK = ['Porto Alegre', 'Caxias do Sul', 'Pelotas', 'Santa Maria', 'Rio Grande', 'Novo Hamburgo', 'Passo Fundo', 'Uruguaiana', 'Bagé', 'Torres'];
  var TZ = 'America/Sao_Paulo';

  var state = {
    cities: [],
    index: new Map(),
    current: null,
    requestId: 0,
    elevation: null,
    chart: null
  };

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* ------------------------------------------------------------- utilities -- */
  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function normalize(value) {
    return String(value == null ? '' : value)
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }

  var nf0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
  var nf1 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  function num(value, digits) {
    if (value == null || value === '' || isNaN(Number(value))) return '--';
    return (digits === 0 ? nf0 : nf1).format(Number(value));
  }

  function debounce(fn, wait) {
    var timer = null;
    return function () {
      var args = arguments, ctx = this;
      clearTimeout(timer);
      timer = setTimeout(function () { fn.apply(ctx, args); }, wait);
    };
  }

  function fetchJson(url, timeoutMs) {
    var controller = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, timeoutMs || 14000) : null;
    return fetch(url, { signal: controller ? controller.signal : undefined, headers: { Accept: 'application/json' } })
      .then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      })
      .finally(function () { if (timer) clearTimeout(timer); });
  }

  // Algumas fontes (ex.: clima.rs) bloqueiam CORS no navegador. Tenta direto e,
  // em caso de falha, através de proxies públicos de CORS (em cadeia).
  function fetchJsonSmart(url, timeoutMs) {
    var enc = encodeURIComponent(url);
    var candidates = [
      url,
      'https://api.allorigins.win/raw?url=' + enc,
      'https://api.allorigins.win/raw?url=' + enc,
      'https://api.codetabs.com/v1/proxy?quest=' + enc,
      'https://api.codetabs.com/v1/proxy?quest=' + enc,
      'https://corsproxy.io/?url=' + enc,
      'https://corsproxy.io/?url=' + enc,
      'https://cors.eu.org/' + url,
      'https://cors.eu.org/' + url,
      'https://api.allorigins.win/raw?url=' + enc
    ];
    function attempt(i) {
      if (i >= candidates.length) return Promise.reject(new Error('Todas as fontes falharam'));
      return fetchJson(candidates[i], timeoutMs).catch(function () { return attempt(i + 1); });
    }
    return attempt(0);
  }

  function fetchText(url, timeoutMs) {
    var controller = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, timeoutMs || 20000) : null;
    return fetch(url, { signal: controller ? controller.signal : undefined })
      .then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.text();
      })
      .finally(function () { if (timer) clearTimeout(timer); });
  }

  function haversine(lat1, lon1, lat2, lon2) {
    var R = 6371, toRad = Math.PI / 180;
    var dLat = (lat2 - lat1) * toRad, dLon = (lon2 - lon1) * toRad;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  /* ------------------------------------------------------------------ icons -- */
  var ICONS = {
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.4v2.2M12 19.4v2.2M2.4 12h2.2M19.4 12h2.2M5.2 5.2l1.6 1.6M17.2 17.2l1.6 1.6M18.8 5.2l-1.6 1.6M6.8 17.2l-1.6 1.6"/></svg>',
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z"/></svg>',
    cloud: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19a4.5 4.5 0 0 0 .5-8.96A6 6 0 0 0 6.2 9.5 4.25 4.25 0 0 0 7 19h10.5Z"/></svg>',
    rain: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 15a4.5 4.5 0 0 0 .5-8.96A6 6 0 0 0 6.2 5.5 4.25 4.25 0 0 0 7 15h10.5Z"/><path d="M8.5 18.5 7.6 21M12.5 18.5 11.6 21M16.5 18.5 15.6 21"/></svg>',
    wind: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8.5h11a3 3 0 1 0-3-3"/><path d="M3 12.5h15a3 3 0 1 1-3 3"/><path d="M3 16.5h7"/></svg>',
    drop: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5s6 6.2 6 10.2a6 6 0 0 1-12 0C6 9.7 12 3.5 12 3.5Z"/></svg>',
    thermo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M14 14.8V5.5a2 2 0 1 0-4 0v9.3a4 4 0 1 0 4 0Z"/></svg>',
    uv: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="3.6"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/></svg>',
    gauge: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 18a8 8 0 1 1 16 0"/><path d="m12 14 3.5-3.5"/></svg>',
    external: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6"/><path d="M20 4 11 13"/><path d="M18 14.5V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h4.5"/></svg>'
  };

  function conditionFrom(current, isDay) {
    if (!current) return { label: 'Sem dados', icon: 'cloud', tone: 'cloud' };
    var rain = Number(current.rain) || 0;
    var wind = Number(current.wind_speed_10m) || 0;
    var temp = Number(current.temperature_2m);
    var uv = Number(current.uv_index) || 0;

    if (rain > 2.5) return { label: 'Chuva', icon: 'rain', tone: 'rain' };
    if (rain > 0.2) return { label: 'Chuva fraca', icon: 'rain', tone: 'rain' };
    if (wind >= 40) return { label: 'Ventania', icon: 'wind', tone: 'wind' };
    if (temp >= 30) return { label: 'Calor intenso', icon: 'sun', tone: 'hot' };
    if (temp <= 10) return { label: 'Frio', icon: 'moon', tone: 'cold' };
    if (uv >= 8) return { label: 'Céu limpo', icon: isDay ? 'sun' : 'moon', tone: isDay ? 'hot' : 'cold' };
    if (wind >= 20) return { label: 'Ventoso', icon: 'wind', tone: 'wind' };
    return { label: isDay ? 'Céu limpo' : 'Noite limpa', icon: isDay ? 'sun' : 'moon', tone: isDay ? 'sun' : 'cold' };
  }

  function windDirection(deg) {
    var dirs = ['N', 'NNE', 'NE', 'ENE', 'L', 'LSE', 'SE', 'SSE', 'S', 'SSO', 'SO', 'OSO', 'O', 'ONO', 'NO', 'NNO'];
    return dirs[Math.round(((Number(deg) || 0) % 360) / 22.5) % 16];
  }

  function uvTone(uv) {
    if (uv < 3) return { label: 'Baixo', color: '#34d399' };
    if (uv < 6) return { label: 'Moderado', color: '#fbbf24' };
    if (uv < 8) return { label: 'Alto', color: '#fb923c' };
    if (uv < 11) return { label: 'Muito alto', color: '#f87171' };
    return { label: 'Extremo', color: '#c084fc' };
  }

  function aqiTone(aqi) {
    if (aqi <= 20) return { label: 'Boa', color: '#34d399' };
    if (aqi <= 40) return { label: 'Razoável', color: '#a3e635' };
    if (aqi <= 60) return { label: 'Moderada', color: '#fbbf24' };
    if (aqi <= 80) return { label: 'Ruim', color: '#fb923c' };
    if (aqi <= 100) return { label: 'Muito ruim', color: '#f87171' };
    return { label: 'Péssima', color: '#c084fc' };
  }

  /* ------------------------------------------------------------ city loading -- */
  function loadCities() {
    if (state.cities.length) return Promise.resolve(state.cities);
    return fetchJson(DATA_URL, 25000).then(function (json) {
      var list = [];
      for (var i = 0; i < json.length; i++) {
        var entry = json[i];
        if (!entry || typeof entry !== 'object') continue;
        var name = Object.keys(entry)[0];
        var data = entry[name];
        if (!data) continue;
        list.push({ name: name, data: data, ibge: data.atr_ibge_codigo_cidade || '' });
        state.index.set(normalize(name), data);
      }
      list.sort(function (a, b) { return a.name.localeCompare(b.name, 'pt-BR'); });
      state.cities = list;
      return list;
    });
  }

  function searchCities(query, limit) {
    var q = normalize(query);
    if (!q) return state.cities.slice(0, limit || 8);
    var starts = [], contains = [];
    for (var i = 0; i < state.cities.length; i++) {
      var city = state.cities[i];
      var n = normalize(city.name);
      if (n.indexOf(q) === 0) starts.push(city);
      else if (n.indexOf(q) > -1) contains.push(city);
      if (starts.length >= (limit || 8)) break;
    }
    return starts.concat(contains).slice(0, limit || 8);
  }

  function cityByName(name) {
    if (!name || !normalize(name)) return null;
    var direct = state.index.get(normalize(name));
    if (direct) return { name: name, data: direct, ibge: direct.atr_ibge_codigo_cidade };
    var found = searchCities(name, 1)[0];
    return found || null;
  }

  /* ------------------------------------------------------------- ui: search -- */
  function setupSearch() {
    var input = $('#search');
    var box = $('#suggestions');
    var activeIndex = -1;

    function close() {
      box.hidden = true;
      input.setAttribute('aria-expanded', 'false');
      activeIndex = -1;
    }

    function open(items) {
      if (!items.length) {
        box.innerHTML = '<li class="sug-empty">Nenhuma cidade encontrada.</li>';
      } else {
        box.innerHTML = items.map(function (city, i) {
          return '<li role="option" data-name="' + esc(city.name) + '" aria-selected="' + (i === 0) + '">' +
            '<span>' + esc(city.name) + '</span>' +
            '<span class="sug-ibge">' + esc(city.ibge || '') + '</span></li>';
        }).join('');
      }
      box.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      activeIndex = -1;
    }

    input.addEventListener('input', debounce(function () {
      var items = searchCities(input.value, 8);
      if (!input.value.trim() && document.activeElement === input) { open(state.cities.slice(0, 8)); return; }
      open(items);
      if (!items.length && input.value.trim().length >= 3) {
        // Fallback Open-Meteo Geocoding, desambiguado para o RS.
        var q = input.value.trim();
        fetchJson('https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(q) +
          '&count=10&language=pt&format=json&countryCode=BR', 10000).then(function (json) {
          if (input.value.trim() !== q) return;
          var found = ((json && json.results) || [])
            .filter(function (r) { return r.admin1 === 'Rio Grande do Sul'; })
            .map(function (r) { return cityByName(r.name); })
            .filter(Boolean);
          var seen = {};
          found = found.filter(function (c) { if (seen[c.name]) return false; seen[c.name] = 1; return true; });
          if (found.length) open(found.slice(0, 8));
        }).catch(function () {});
      }
    }, 90));

    input.addEventListener('focus', function () {
      if (!input.value.trim()) open(state.cities.slice(0, 8));
    });

    input.addEventListener('keydown', function (event) {
      var items = $$('li[role="option"]', box);
      if (event.key === 'Escape') { close(); input.blur(); return; }
      if (box.hidden || !items.length) return;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        activeIndex = event.key === 'ArrowDown'
          ? (activeIndex + 1) % items.length
          : (activeIndex - 1 + items.length) % items.length;
        items.forEach(function (li, i) { li.setAttribute('aria-selected', String(i === activeIndex)); });
        items[activeIndex].scrollIntoView({ block: 'nearest' });
      }
      if (event.key === 'Enter') {
        event.preventDefault();
        var pick = items[activeIndex > -1 ? activeIndex : 0];
        if (pick) selectCity(pick.getAttribute('data-name'));
      }
    });

    box.addEventListener('click', function (event) {
      var li = event.target.closest('li[role="option"]');
      if (!li) return;
      selectCity(li.getAttribute('data-name'));
      input.value = li.getAttribute('data-name');
      close();
    });

    document.addEventListener('click', function (event) {
      if (!event.target.closest('.search')) close();
    });

    $('#geo').addEventListener('click', useGeolocation);
  }

  function useGeolocation() {
    if (!navigator.geolocation) return;
    var btn = $('#geo');
    btn.style.opacity = '0.4';
    navigator.geolocation.getCurrentPosition(function (position) {
      btn.style.opacity = '';
      var lat = position.coords.latitude, lon = position.coords.longitude;
      var best = null, bestDistance = Infinity;
      state.cities.forEach(function (city) {
        var d = haversine(lat, lon, Number(city.data.atr_cidade_lat), Number(city.data.atr_cidade_lon));
        if (d < bestDistance) { bestDistance = d; best = city; }
      });
      if (best) selectCity(best.name);
    }, function () {
      btn.style.opacity = '';
      btn.title = 'Localização indisponível';
    }, { timeout: 9000 });
  }

  function setupQuickChips() {
    var wrap = $('#quick-chips');
    wrap.innerHTML = QUICK.map(function (name) {
      return '<button class="chip" type="button" data-city="' + esc(name) + '">' + esc(name) + '</button>';
    }).join('');
    wrap.addEventListener('click', function (event) {
      var chip = event.target.closest('.chip');
      if (chip) selectCity(chip.getAttribute('data-city'));
    });
  }

  /* --------------------------------------------------------------- pipeline -- */
  function selectCity(name) {
    var city = cityByName(name);
    if (!city) return;
    state.current = city;
    state.requestId++;
    var id = state.requestId;

    $('#empty').hidden = true;
    $('#app').hidden = false;
    $('#city-name').textContent = city.name;
    $('#city-ibge').textContent = 'IBGE ' + (city.data.atr_ibge_codigo_cidade || '—');
    $('#city-coords').textContent = num(city.data.atr_cidade_lat, 1) + ', ' + num(city.data.atr_cidade_lon, 1);
    $('#city-ibge-link').href = city.data.url_ibge_cidade || '#';
    $('#city-osm-link').href = city.data.url_openstreetmap_v1_nominatim || '#';
    $('#raw-json').textContent = JSON.stringify(city.data, null, 2);

    $$('.chip').forEach(function (chip) {
      chip.classList.toggle('active', chip.getAttribute('data-city') === city.name);
    });

    resetCards();
    loadAll(city, id);
    if (history.replaceState) history.replaceState(null, '', '?city=' + encodeURIComponent(city.name));
  }

  function resetCards() {
    if (state.radarTimer) { clearInterval(state.radarTimer); state.radarTimer = null; }
    ['avisos', 'estacao', 'eventos', 'daily', 'hourly', 'radar', 'nowcasting', 'cemaden', 'queimadas', 'ensemble', 'air', 'sun', 'geo', 'camera', 'hidro', 'marine', 'ioc', 'radiation', 'soil', 'solar', 'agro', 'flood', 'monitorar', 'visibilidade', 'pressao', 'rajada', 'seasonal', 'nasa', 'natureza', 'iss', 'consenso', 'raios', 'ana', 'historico', 'gdacs', 'sensor', 'goes', 'satelite', 'no2', 'opensense'].forEach(function (key) {
      var body = $('#card-' + key + ' .card-body');
      if (!body) return;
      body.setAttribute('data-state', 'loading');
      body.innerHTML = key === 'daily'
        ? '<div class="skeleton sk-row"></div><div class="skeleton sk-row"></div>'
        : key === 'hourly' ? '<div class="skeleton sk-chart"></div>'
          : (key === 'hidro' ? '<div class="skeleton sk-row"></div><div class="skeleton sk-row"></div>'
            : '<div class="skeleton sk-line"></div><div class="skeleton sk-line"></div>');
    });
    var floodCard = $('#card-flood'); if (floodCard) floodCard.hidden = false;
    $('#hero-metrics').innerHTML = '';
    $('#temp').textContent = '--';
    $('#condition').textContent = 'Carregando…';
    $('#feels').textContent = 'Sensação térmica --';
    $('#hero-updated').textContent = '';
    $('#hero-icon').innerHTML = ICONS.cloud;
    $('#hero-icon').setAttribute('data-tone', 'cloud');
  }

  function setCard(key, html) {
    var body = $('#card-' + key + ' .card-body');
    if (!body) return;
    body.setAttribute('data-state', 'ok');
    body.innerHTML = html;
  }

  function failCard(key, message) {
    var body = $('#card-' + key + ' .card-body');
    if (!body) return;
    body.setAttribute('data-state', 'error');
    body.textContent = message || 'Fonte indisponível no momento.';
  }

  function loadAll(city, id) {
    var d = city.data;
    var lat = d.atr_cidade_lat, lon = d.atr_cidade_lon;

    var currentUrl = d.url_openmeteo_clima_atual;
    var dailyUrl = d.url_openmeteo_previsao_7d;
    var airUrl = d.url_openmeteo_qualidade_ar;
    var sunUrl = d.url_sunrise_sunset;
    var elevUrl = d.url_opentopodata;

    fetchJson(currentUrl).then(function (json) {
      if (id !== state.requestId) return;
      state.elevation = json && json.elevation != null ? json.elevation : null;
      renderHero(json, d);
      renderMetrics(json);
      var hourly = (json.hourly && json.hourly.precipitation_probability) || [];
      renderHourly(hourly, json.hourly && json.hourly.time);
    }).catch(function () { if (id === state.requestId) { failCard('hourly', 'Série horária indisponível.'); } });

    fetchJson(dailyUrl).then(function (json) {
      if (id !== state.requestId) return;
      renderDaily(json);
    }).catch(function () { if (id === state.requestId) failCard('daily', 'Previsão estendida indisponível.'); });

    fetchJson(airUrl).then(function (json) {
      if (id !== state.requestId) return;
      renderAir(json);
    }).catch(function () { if (id === state.requestId) failCard('air', 'Qualidade do ar indisponível.'); });

    fetchJson(sunUrl).then(function (json) {
      if (id !== state.requestId) return;
      renderSun(json);
    }).catch(function () { if (id === state.requestId) failCard('sun', 'Dados de sol indisponíveis.'); });

    fetchJsonSmart(elevUrl).then(function (json) {
      if (id !== state.requestId) return;
      renderGeo(json, d);
    }).catch(function () {
      if (id !== state.requestId) return;
      var fallbackUrl = d.url_open_elevation;
      if (fallbackUrl) {
        fetchJsonSmart(fallbackUrl, 12000).then(function (json) {
          if (id !== state.requestId) return;
          var results = (json && json.results) || [];
          renderGeo({ results: results }, d);
        }).catch(function () {
          if (id !== state.requestId) return;
          if (state.elevation != null) renderGeo({ results: [{ elevation: state.elevation }] }, d, 'Open-Meteo');
          else failCard('geo', 'Altitude indisponível (limite da fonte).');
        });
      } else if (state.elevation != null) {
        renderGeo({ results: [{ elevation: state.elevation }] }, d, 'Open-Meteo');
      } else {
        failCard('geo', 'Altitude indisponível (limite da fonte).');
      }
    });

    renderHidro(d, id);
    renderMarine(d, id);
    renderRadiation(d, id);
    renderSoil(d, id);
    renderSolar(d, id);
    renderAgro(d, id);
    renderVisibility(d, id);
    renderPressao(d, id);
    renderFlood(d, id);
    renderMonitorar(d, id);
    renderAvisos(d, id);
    renderRadar(d, id);
    renderCemaden(d, id);
    renderEnsemble(d, id);
    renderRajada(d, id);
    renderCamera(d, id);
    renderEstacao(d, id);
    renderEventos(d, id);
    renderNowcasting(d, id);
    renderQueimadas(d, id);
    renderIoc(d, id);
    renderSeasonal(d, id);
    renderNasa(d, id);
    renderNatureza(d, id);
    renderIss(d, id);
    renderConsenso(d, id);
    renderRaios(d, id);
    renderAna(d, id);
    renderHistorico(d, id);
    renderGdacs(d, id);
    renderSensor(d, id);
    renderGoes(d, id);
    renderSatelite(d, id);
    renderNo2(d, id);
    renderOpenSense(d, id);
    renderSources(d);
  }

  /* ------------------------------------------------------------------ hero -- */
  function renderHero(json, d) {
    var c = json.current || {};
    var isDay = isDaytime(d, json.current ? json.current.time : null);
    var cond = conditionFrom(c, isDay);

    $('#hero-icon').innerHTML = ICONS[cond.icon] || ICONS.cloud;
    $('#hero-icon').setAttribute('data-tone', cond.tone);
    $('#temp').textContent = num(c.temperature_2m, 1);
    $('#condition').textContent = cond.label;
    $('#feels').textContent = 'Sensação térmica ' + num(c.apparent_temperature, 1) + ' °C';

    var updated = c.time ? String(c.time).replace('T', ' ') : '';
    $('#hero-updated').textContent = updated
      ? 'Atualizado em ' + updated + ' (hora local da fonte · ' + TZ + ') · Open-Meteo'
      : 'Fonte: Open-Meteo';
  }

  function isDaytime(d, currentTime) {
    var lat = Number(d.atr_cidade_lat), lon = Number(d.atr_cidade_lon);
    if (!currentTime) return true;
    var now = new Date(currentTime + (currentTime.length <= 16 ? ':00' : ''));
    if (isNaN(now.getTime())) return true;
    var dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var minutes = (now - dayStart) / 60000;
    var solar = 12 + (lon / 15) * -1;
    return minutes > (solar - 6) * 60 && minutes < (solar + 6) * 60;
  }

  function renderMetrics(json) {
    var c = json.current || {};
    var uv = Number(c.uv_index);
    var uvInfo = uvTone(uv);
    var metrics = [
      { icon: 'drop', label: 'Umidade', value: num(c.relative_humidity_2m, 0), unit: '%' },
      { icon: 'wind', label: 'Vento', value: num(c.wind_speed_10m, 1), unit: 'km/h ' + windDirection(c.wind_direction_10m) },
      { icon: 'rain', label: 'Chuva agora', value: num(c.rain, 1), unit: 'mm' },
      { icon: 'uv', label: 'UV', value: num(c.uv_index, 1), unit: uvInfo.label }
    ];
    $('#hero-metrics').innerHTML = metrics.map(function (m) {
      return '<div class="metric"><span>' + ICONS[m.icon] + m.label + '</span><b>' + m.value +
        ' <small>' + esc(m.unit) + '</small></b></div>';
    }).join('');
  }

  /* ----------------------------------------------------------------- daily -- */
  function renderDaily(json) {
    var daily = json.daily || {};
    var times = daily.time || [];
    if (!times.length) { failCard('daily', 'Previsão indisponível.'); return; }

    var html = '<div class="daily">';
    for (var i = 0; i < times.length; i++) {
      var date = new Date(times[i] + 'T12:00:00');
      var max = daily.temperature_2m_max ? daily.temperature_2m_max[i] : null;
      var min = daily.temperature_2m_min ? daily.temperature_2m_min[i] : null;
      var rain = daily.precipitation_sum ? daily.precipitation_sum[i] : null;
      var wind = daily.wind_speed_10m_max ? daily.wind_speed_10m_max[i] : null;
      var cond = conditionFrom({ temperature_2m: max, rain: rain, wind_speed_10m: wind, uv_index: 0 }, true);

      html += '<div class="day' + (i === 0 ? ' today' : '') + '">' +
        '<span class="day-name">' + (i === 0 ? 'Hoje' : esc(date.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', ''))) + '</span>' +
        '<span class="day-date">' + esc(date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })) + '</span>' +
        '<span class="day-ico">' + (ICONS[cond.icon] || ICONS.cloud) + '</span>' +
        '<span class="day-temps"><b>' + num(max, 0) + '°</b><span>' + num(min, 0) + '°</span></span>' +
        '<span class="day-rain">' + ICONS.drop + num(rain, 1) + ' mm</span>' +
        '</div>';
    }
    html += '</div>';
    setCard('daily', html);
  }

  /* ---------------------------------------------------------------- hourly -- */
  function renderHourly(probabilities, times) {
    if (!probabilities || !probabilities.length) { failCard('hourly', 'Série horária indisponível.'); return; }
    var canvas = $('#rain-chart');
    if (!canvas) {
      setCard('hourly', '<div class="chart-wrap"><canvas id="rain-chart"></canvas>' +
        '<div class="chart-legend"><span><i style="background:linear-gradient(180deg,#4da3ff,#7c5cff)"></i>Probabilidade de precipitação (%)</span></div></div>');
      canvas = $('#rain-chart');
    } else {
      var body = $('#card-hourly .card-body');
      body.setAttribute('data-state', 'ok');
      if (!canvas.parentNode) body.innerHTML = '<div class="chart-wrap"><canvas id="rain-chart"></canvas>' +
        '<div class="chart-legend"><span><i style="background:linear-gradient(180deg,#4da3ff,#7c5cff)"></i>Probabilidade de precipitação (%)</span></div></div>';
      canvas = $('#rain-chart');
    }
    state.chart = { data: probabilities, times: times || [] };
    drawChart();
  }

  function drawChart() {
    var canvas = $('#rain-chart');
    if (!canvas || !state.chart) return;
    var data = state.chart.data;
    var dpr = window.devicePixelRatio || 1;
    var width = canvas.clientWidth || 600;
    var height = 168;

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    var padTop = 12, padBottom = 22, padLeft = 26, padRight = 6;
    var plotW = width - padLeft - padRight;
    var plotH = height - padTop - padBottom;

    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.fillStyle = 'rgba(147,162,192,0.75)';
    ctx.font = '10px ' + getComputedStyle(document.body).fontFamily;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    [0, 50, 100].forEach(function (tick) {
      var y = padTop + plotH - (tick / 100) * plotH;
      ctx.beginPath();
      ctx.moveTo(padLeft, y);
      ctx.lineTo(width - padRight, y);
      ctx.stroke();
      ctx.fillText(String(tick), padLeft - 6, y);
    });

    var n = data.length;
    var slot = plotW / n;
    var barW = Math.max(2, Math.min(14, slot * 0.62));
    var gradient = ctx.createLinearGradient(0, padTop, 0, padTop + plotH);
    gradient.addColorStop(0, '#7c5cff');
    gradient.addColorStop(1, '#4da3ff');

    for (var i = 0; i < n; i++) {
      var value = Math.max(0, Math.min(100, Number(data[i]) || 0));
      var barH = (value / 100) * plotH;
      var x = padLeft + i * slot + (slot - barW) / 2;
      var y = padTop + plotH - barH;
      ctx.fillStyle = gradient;
      ctx.globalAlpha = value > 0 ? 1 : 0.25;
      roundRect(ctx, x, y, barW, Math.max(barH, 2), Math.min(4, barW / 2));
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    ctx.fillStyle = 'rgba(107,122,153,0.9)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    var step = Math.ceil(n / 6);
    for (var j = 0; j < n; j += step) {
      var label = state.chart.times[j] ? String(state.chart.times[j]).slice(11, 16) : '';
      if (label) ctx.fillText(label, padLeft + j * slot + slot / 2, padTop + plotH + 6);
    }
  }

  function roundRect(ctx, x, y, w, h, r) {
    var radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  /* ------------------------------------------------------------------- air -- */
  function renderAir(json) {
    var c = json.current || {};
    var aqi = Number(c.european_aqi);
    var tone = aqiTone(aqi);
    var pollutants = [
      { label: 'PM2,5', value: c.pm2_5, unit: 'µg/m³' },
      { label: 'PM10', value: c.pm10, unit: 'µg/m³' },
      { label: 'O₃', value: c.ozone, unit: 'µg/m³' },
      { label: 'NO₂', value: c.nitrogen_dioxide, unit: 'µg/m³' },
      { label: 'CO', value: c.carbon_monoxide, unit: 'µg/m³' }
    ];

    setCard('air',
      '<div class="aqi">' +
        '<div class="aqi-num" style="background:' + tone.color + '">' + (isNaN(aqi) ? '--' : Math.round(aqi)) + '</div>' +
        '<div class="aqi-meta"><strong>Índice europeu: ' + tone.label + '</strong>' +
        '<span>European AQI · ' + (c.time ? esc(String(c.time).replace('T', ' ')) : 'agora') + '</span></div>' +
      '</div>' +
      '<div class="pollutants">' + pollutants.map(function (p) {
        return '<div class="pollutant"><span>' + p.label + '</span><b>' + num(p.value, 1) +
          ' <small>' + p.unit + '</small></b></div>';
      }).join('') + '</div>');
  }

  /* ------------------------------------------------------------------- sun -- */
  function sunTime(value) {
    if (!value) return '--';
    var d = new Date(value);
    if (isNaN(d.getTime())) return '--';
    return esc(d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: TZ }));
  }

  function renderSun(json) {
    var results = json.results || {};
    var sunrise = results.sunrise ? new Date(results.sunrise) : null;
    var sunset = results.sunset ? new Date(results.sunset) : null;
    var noon = results.solar_noon ? new Date(results.solar_noon) : null;
    var valid = sunrise && sunset && !isNaN(sunrise) && !isNaN(sunset);

    var dayLength = valid ? (sunset - sunrise) / 3600000
      : (results.day_length ? results.day_length / 3600 : null);

    var progress = 0;
    var caption = '—';
    if (valid) {
      var now = Date.now();
      progress = Math.max(0, Math.min(100, ((now - sunrise) / (sunset - sunrise)) * 100));
      var hours = Math.floor(dayLength);
      var minutes = Math.round((dayLength - hours) * 60);
      caption = hours + 'h' + String(minutes).padStart(2, '0') + ' de luz · ' +
        (progress <= 0 ? 'antes do nascer do sol' : progress >= 100 ? 'após o pôr do sol' : 'sol a ' + Math.round(progress) + '% do percurso');
    }

    var twilight = [
      { label: 'Crepúsculo civil', begin: results.civil_twilight_begin, end: results.civil_twilight_end },
      { label: ' Náutico', begin: results.nautical_twilight_begin, end: results.nautical_twilight_end },
      { label: 'Astronômico', begin: results.astronomical_twilight_begin, end: results.astronomical_twilight_end }
    ].filter(function (t) { return t.begin || t.end; });

    var html =
      '<div class="sun-times">' +
        '<div class="sun-time"><span>Nascer do sol</span><b>' + sunTime(results.sunrise) + '</b></div>' +
        '<div class="sun-time" style="text-align:center"><span>Meio-dia solar</span><b>' + sunTime(results.solar_noon) + '</b></div>' +
        '<div class="sun-time" style="text-align:right"><span>Pôr do sol</span><b>' + sunTime(results.sunset) + '</b></div>' +
      '</div>' +
      '<div class="sun-track"><i style="width:' + progress.toFixed(1) + '%"></i></div>' +
      '<p class="sun-caption">' + esc(caption) + '</p>' +
      (twilight.length ? '<div class="sun-twilight">' + twilight.map(function (t) {
        return '<div class="sun-twi"><span>' + esc(t.label.trim()) + '</span><b>' + sunTime(t.begin) + ' – ' + sunTime(t.end) + '</b></div>';
      }).join('') + '</div>' : '');

    setCard('sun', html);
  }

  /* ------------------------------------------------------------------- geo -- */
  function renderGeo(json, d, source) {
    var results = json.results || [];
    var elevation = results.length ? results[0].elevation : null;
    var label = source ? ' (' + source + ')' : ' (SRTM 90m)';
    $('#card-geo .card-src').textContent = source ? source.toLowerCase() : 'opentopodata';
    var rows = [
      { label: 'Altitude' + label, value: num(elevation, 0) + ' m' },
      { label: 'Latitude', value: num(d.atr_cidade_lat, 1) },
      { label: 'Longitude', value: num(d.atr_cidade_lon, 1) },
      { label: 'Código IBGE', value: esc(d.atr_ibge_codigo_cidade || '—') }
    ];
    setCard('geo', '<div class="geo-rows">' + rows.map(function (r) {
      return '<div class="geo-row"><span>' + r.label + '</span><b>' + r.value + '</b></div>';
    }).join('') + '</div>');
  }

  /* ----------------------------------------------------------------- hidro -- */
  function renderHidro(d, id) {
    var url = d.url_clima_rs_v1_ana_cotas;
    if (!url) { failCard('hidro', 'Sem dados hidrológicos.'); return; }

    fetchJsonSmart(url).then(function (json) {
      if (id != null && id !== state.requestId) return;
      var stations = Array.isArray(json) ? json : (json && json.estacoes) || [];
      if (!stations.length) { failCard('hidro', 'Nenhuma estação de nível próxima.'); return; }

      var html = '<div class="hydro-list">' + stations.map(function (s) {
        var level = s.nivelMetros != null ? num(s.nivelMetros, 2) : (s.nivelCm != null ? num(Number(s.nivelCm) / 100, 2) : '--');
        var statusColor = s.statusColor || '#93a2c0';
        var statusLabel = s.statusLabel || s.status || '—';
        var trend = s.taxaMudanca ? esc(s.taxaMudanca) : '';
        var when = s.dataHoraShort ? esc(s.dataHoraShort) : '';
        return '<div class="hydro-row">' +
          '<div class="hydro-top">' +
            '<span class="hydro-rio">' + esc(s.rio || s.nomeEstacao || 'Estação') + '</span>' +
            '<span class="hydro-status" style="color:' + statusColor + ';border-color:' + statusColor + '55;background:' + statusColor + '1a">' + esc(statusLabel) + '</span>' +
          '</div>' +
          '<div class="hydro-mid">' +
            '<span class="hydro-est">' + esc(s.nomeEstacao || '') + (s.codigoEstacao ? ' · ' + esc(s.codigoEstacao) : '') + '</span>' +
            '<b class="hydro-level">' + level + ' <small>m</small></b>' +
          '</div>' +
          (trend || when ? '<div class="hydro-foot">' + (trend ? '<span>' + trend + '</span>' : '') + (when ? '<span class="hydro-when">' + when + '</span>' : '') + '</div>' : '') +
        '</div>';
      }).join('') + '</div>';

      setCard('hidro', html);
    }).catch(function () {
      if (id != null && id !== state.requestId) return;
      failCard('hidro', 'Níveis de rios indisponíveis no momento.');
    });
  }

  /* ---------------------------------------------------------------- marine -- */
  function renderMarine(d, id) {
    var url = d.url_openmeteo_marine;
    if (!url) { failCard('marine', 'Cidade sem orla marítima.'); return; }

    fetchJson(url).then(function (json) {
      if (id != null && id !== state.requestId) return;
      var c = (json && json.current) || {};
      var wave = c.wave_height;
      if (wave == null) { failCard('marine', 'Mar indisponível para esta cidade.'); return; }

      var period = c.wave_period != null ? num(c.wave_period, 1) : null;
      var dir = c.wave_direction != null ? num(c.wave_direction, 0) + '°' : null;
      var when = c.time ? esc(String(c.time).replace('T', ' ')) : '';

      setCard('marine',
        '<div class="marine">' +
          '<div class="marine-main">' +
            '<span class="marine-wave">' + ICONS.drop + '</span>' +
            '<div class="marine-num"><b>' + num(wave, 2) + '</b><small>m</small></div>' +
            '<div class="marine-cap">Altura de onda' + (when ? ' · ' + when : '') + '</div>' +
          '</div>' +
          '<div class="marine-metrics">' +
            (period != null ? '<div><span>Período</span><b>' + period + ' <small>s</small></b></div>' : '') +
            (dir != null ? '<div><span>Direção</span><b>' + dir + '</b></div>' : '') +
          '</div>' +
        '</div>');
    }).catch(function () {
      if (id != null && id !== state.requestId) return;
      failCard('marine', 'Sem dados de mar (cidade sem orla ou fonte indisponível).');
    });
  }

  /* ------------------------------------------------------------- radiation -- */
  function renderRadiation(d, id) {
    var url = d.url_openmeteo_radiacao;
    if (!url) { failCard('radiation', 'Radiação indisponível.'); return; }
    fetchJson(url).then(function (json) {
      if (id != null && id !== state.requestId) return;
      var c = (json && json.current) || {};
      var hourly = (json.hourly && json.hourly.global_tilted_irradiance) || [];
      var peak = hourly.length ? Math.max.apply(null, hourly.map(Number)) : null;
      var when = c.time ? esc(String(c.time).replace('T', ' ')) : '';
      setCard('radiation',
        '<div class="metric-grid">' +
          metricCell('GHI', num(c.shortwave_radiation, 0), 'W/m²') +
          metricCell('Direta', num(c.direct_radiation, 0), 'W/m²') +
          metricCell('Pico GTI', peak != null ? num(peak, 0) : '--', 'W/m²') +
        '</div>' +
        (when ? '<p class="card-note">Atualizado ' + when + '</p>' : ''));
    }).catch(function () {
      if (id != null && id !== state.requestId) return;
      failCard('radiation', 'Radiação solar indisponível.');
    });
  }

  /* ------------------------------------------------------------------ soil -- */
  function renderSoil(d, id) {
    var url = d.url_openmeteo_solo;
    if (!url) { failCard('soil', 'Dados de solo indisponíveis.'); return; }
    fetchJson(url).then(function (json) {
      if (id != null && id !== state.requestId) return;
      var c = (json && json.current) || {};
      var temp = c.soil_temperature_0cm;
      var moist = c.soil_moisture_0_1cm;
      if (temp == null && moist == null) { failCard('soil', 'Dados de solo indisponíveis.'); return; }
      var pct = moist != null ? num(moist * 100, 1) : null;
      var when = c.time ? esc(String(c.time).replace('T', ' ')) : '';
      setCard('soil',
        '<div class="metric-grid">' +
          metricCell('Temp. solo', num(temp, 1), '°C') +
          metricCell('Umidade', pct != null ? pct : '--', '%') +
        '</div>' +
        (when ? '<p class="card-note">Atualizado ' + when + '</p>' : ''));
    }).catch(function () {
      if (id != null && id !== state.requestId) return;
      failCard('soil', 'Dados de solo indisponíveis.');
    });
  }

  /* ----------------------------------------------------------------- solar -- */
  function renderSolar(d, id) {
    var url = d.url_openmeteo_solar;
    if (!url) { failCard('solar', 'Irradiância indisponível.'); return; }
    fetchJson(url).then(function (json) {
      if (id != null && id !== state.requestId) return;
      var hourly = (json.hourly && json.hourly.global_tilted_irradiance) || [];
      var times = (json.hourly && json.hourly.time) || [];
      if (!hourly.length) { failCard('solar', 'Irradiância indisponível.'); return; }
      var nums = hourly.map(Number);
      var peak = Math.max.apply(null, nums);
      var mean = nums.reduce(function (a, b) { return a + b; }, 0) / nums.length;
      var peakIdx = nums.indexOf(peak);
      var peakTime = times[peakIdx] ? esc(String(times[peakIdx]).slice(11, 16)) : '';
      setCard('solar',
        '<div class="metric-grid">' +
          metricCell('Pico', num(peak, 0), 'W/m²' + (peakTime ? ' · ' + peakTime : '')) +
          metricCell('Média', num(mean, 0), 'W/m²') +
        '</div>');
    }).catch(function () {
      if (id != null && id !== state.requestId) return;
      failCard('solar', 'Irradiância solar indisponível.');
    });
  }

  /* ------------------------------------------------------------------ agro -- */
    /* -------------------------------------------------------------- agro -- */
  function renderAgro(d, id) {
    var url = d.url_openmeteo_agro;
    if (!url) { failCard('agro', 'ET0 indisponível.'); return; }
    fetchJson(url).then(function (json) {
      if (id != null && id !== state.requestId) return;
      var daily = (json && json.daily) || {};
      var times = daily.time || [];
      var et0 = daily.et0_fao_evapotranspiration || [];
      if (!times.length) { failCard('agro', 'ET0 indisponível.'); return; }
      var total = et0.reduce(function (a, b) { return a + (Number(b) || 0); }, 0);
      var html = '<div class="agro-total"><span>ET0 acumulada · 7 dias</span><b>' + num(total, 1) + ' <small>mm</small></b></div>' +
        '<div class="agro-list">' + times.map(function (t, i) {
          var date = new Date(t + 'T12:00:00');
          var label = i === 0 ? 'Hoje' : esc(date.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', ''));
          return '<div class="agro-row"><span>' + label + '</span><b>' + num(et0[i], 1) + ' <small>mm</small></b></div>';
        }).join('') + '</div>';
      setCard('agro', html);
    }).catch(function () {
      if (id != null && id !== state.requestId) return;
      failCard('agro', 'Evapotranspiração indisponível.');
    });
  }

  /* ------------------------------------------------------------- visibility -- */
  function renderVisibility(d, id) {
    var url = d.url_openmeteo_visibilidade_pressao;
    if (!url) { failCard('visibilidade', 'Visibilidade indisponível.'); return; }
    fetchJson(url).then(function (json) {
      if (id != null && id !== state.requestId) return;
      var current = (json && json.current) || {};
      var vis = current.visibility;
      if (vis == null) { failCard('visibilidade', 'Visibilidade indisponÃ­vel.'); return; }
      var when = current.time ? esc(String(current.time).replace('T', ' ')) : '';
      setCard('visibilidade',
        '<div class="metric-grid">' +
          metricCell('Visibilidade', num(vis, 0), 'm') +
        '</div>' +
        (when ? '<p class="card-note">Atualizado ' + when + '</p>' : ''));
    }).catch(function () {
      if (id != null && id !== state.requestId) return;
      failCard('visibilidade', 'Visibilidade indisponível.');
    });
  }

  /* ------------------------------------------------------------- pressure -- */
  function renderPressao(d, id) {
    var url = d.url_openmeteo_visibilidade_pressao;
    if (!url) { failCard('pressao', 'Pressão indisponível.'); return; }
    fetchJson(url).then(function (json) {
      if (id != null && id !== state.requestId) return;
      var current = (json && json.current) || {};
      var pressure = current.surface_pressure || current.pressure_msl;
      if (pressure == null) { failCard('pressao', 'PressÃ£o atmosfÃ©rica indisponÃ­vel.'); return; }
      var when = current.time ? esc(String(current.time).replace('T', ' ')) : '';
      setCard('pressao',
        '<div class="metric-grid">' +
          metricCell('Pressão', num(pressure, 0), 'hPa') +
        '</div>' +
        (when ? '<p class="card-note">Atualizado ' + when + '</p>' : ''));
    }).catch(function () {
      if (id != null && id !== state.requestId) return;
      failCard('pressao', 'Pressão atmosférica indisponível.');
    });
  }

  /* --------------------------------------------------------------- flood -- */function renderFlood(d, id) {
    var lat = Number(d.atr_cidade_lat), lon = Number(d.atr_cidade_lon);
    var url = 'https://flood-api.open-meteo.com/v1/flood?latitude=' + lat + '&longitude=' + lon +
      '&daily=river_discharge,river_discharge_p25,river_discharge_p75&forecast_days=7&timezone=America%2FSao_Paulo';
    fetchJson(url).then(function (json) {
      if (id != null && id !== state.requestId) return;
      var daily = (json && json.daily) || {};
      var times = daily.time || [], vals = daily.river_discharge || [];
      var p25 = daily.river_discharge_p25 || [], p75 = daily.river_discharge_p75 || [];
      var card = $('#card-flood');
      if (!times.length || vals[0] == null) { if (card) card.hidden = true; return; }
      var html = '<div class="flood-total"><span>Vazão modelada hoje · célula de ~5 km</span><b>' + num(vals[0], 1) + ' <small>m³/s</small></b></div>' +
        '<div class="agro-list">' + times.map(function (t, i) {
          if (vals[i] == null) return '';
          var date = new Date(t + 'T12:00:00');
          var label = i === 0 ? 'Hoje' : esc(date.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', ''));
          var faixa = (p25[i] != null && p75[i] != null)
            ? ' <small>faixa ' + num(p25[i], 1) + '–' + num(p75[i], 1) + '</small>' : '';
          return '<div class="agro-row"><span>' + label + '</span><b>' + num(vals[i], 1) + ' <small>m³/s</small></b>' + faixa + '</div>';
        }).join('') + '</div>' +
        '<p class="card-note">Vazão modelada pelo GloFAS na célula de ~5 km do ponto — não é nível medido em estação, não nomeia o rio e não é alerta de cheia · Open-Meteo, contém informação modificada do Copernicus Emergency Management Service</p>';
      setCard('flood', html);
    }).catch(function () {
      if (id != null && id !== state.requestId) return;
      failCard('flood', 'Vazão modelada indisponível no momento.');
    });
  }

  /* ---------------------------------------------------------------- monitorar -- */
  function renderMonitorar(d, id) {
    var url = d.url_monitorar_ar;
    if (!url) { failCard('monitorar', 'MMA Monitorar indisponível.'); return; }
    fetchJson(url).then(function (json) {
      if (id != null && id !== state.requestId) return;
      var arr = Array.isArray(json) ? json : (json && json.estacoes) || [];
      if (!arr.length) { failCard('monitorar', 'MMA Monitorar indisponível.'); return; }
      var est = arr[0];
      var temp = est.temperatura || est.temp || null;
      var chuva = est.chuva || est.precipitacao || null;
      var vento = est.vento || null;
      var umid = est.umidade || null;
      var pol = Array.isArray(est.poluentes) ? est.poluentes : [];
      var polData = '';
      var polItem = pol && pol[0] ? pol[0] : null;
      if (polItem && polItem.medicoes && polItem.medicoes.length) {
        var m = polItem.medicoes[0];
        var cls = (m.classificacaoIqAr && m.classificacaoIqAr.noClassificacao) || '';
        polData = '<div class="agro-row"><span>Poluente</span><b>' + esc(polItem.dsPoluente || polItem.noPoluente || '') + '</b></div>' +
          '<div class="agro-row"><span>Qualidade do ar</span><b>' + num(m.indiceQualidadeAr, 1) + ' <small>IAQ</small></b></div>' +
          '<div class="agro-row"><span>Classificação</span><b>' + esc(cls) + '</b></div>' +
          '<div class="agro-row"><span>Medido em</span><b>' + esc(String(m.dtMedicao || '').replace('T', ' ')) + '</b></div>';
      }
      var html = '<div class="agro-list"><div class="agro-row"><span>Estação</span><b>' + esc(est.noEstacao || est.nome || '—') + '</b></div>' +
        '<div class="agro-row"><span>Município</span><b>' + esc((est.municipio && est.municipio.noMunicipio) || '—') + '</b></div>' +
        polData +
        (temp != null ? '<div class="agro-row"><span>Temperatura</span><b>' + num(temp, 1) + ' <small>°C</small></b></div>' : '') +
        (umid != null ? '<div class="agro-row"><span>Umidade</span><b>' + num(umid, 1) + ' <small>%</small></b></div>' : '') +
        (vento != null ? '<div class="agro-row"><span>Vento</span><b>' + num(vento, 1) + ' <small>m/s</small></b></div>' : '') +
        (chuva != null ? '<div class="agro-row"><span>Chuva</span><b>' + num(chuva, 1) + ' <small>mm</small></b></div>' : '') +
        '</div>';
      setCard('monitorar', html);
    }).catch(function () {
      if (id != null && id !== state.requestId) return;
      failCard('monitorar', 'MMA Monitorar indisponível.');
    });
  }

  function metricCell(label, value, unit) {
    return '<div class="metric-cell"><span>' + esc(label) + '</span><b>' + value + ' <small>' + esc(unit) + '</small></b></div>';
  }


  /* ------------------------------------------- avisos / chuva medida / radar -- */
  var sharedCache = {};
  function fetchShared(key, url, smart) {
    if (!sharedCache[key]) {
      sharedCache[key] = (smart ? fetchJsonSmart(url, 15000) : fetchJson(url, 15000))
        .catch(function (e) { delete sharedCache[key]; throw e; });
    }
    return sharedCache[key];
  }

  function renderAvisos(d, id) {
    var ibge = String(d.atr_ibge_codigo_cidade || '');
    function show(rows, fonte) {
      if (id !== state.requestId) return;
      if (!rows.length) {
        setCard('avisos', '<p class="card-note">Sem aviso ativo do INMET para esta cidade.</p>' +
          '<p class="card-note">Fonte: ' + esc(fonte) + '</p>');
        return;
      }
      setCard('avisos', rows.slice(0, 3).map(function (a) {
        var cor = /^#[0-9a-fA-F]{6}$/.test(a.cor || '') ? a.cor : '';
        return '<div class="aviso-row"' + (cor ? ' style="border-left-color:' + cor + '"' : '') + '>' +
          '<b>' + esc(a.titulo || 'Aviso') + (a.severidade ? ' · ' + esc(a.severidade) : '') + '</b>' +
          (a.periodo ? '<span>' + esc(a.periodo) + '</span>' : '') +
          (a.risco ? '<span>' + esc(a.risco) + '</span>' : '') +
        '</div>';
      }).join('') + '<p class="card-note">Fonte: ' + esc(fonte) + '</p>');
    }
    var radarUrl = d.url_radarmeteorologico_alertas;
    var inmetUrl = d.url_inmet_avisos_ativos;
    function viaInmet() {
      if (!inmetUrl) { if (id === state.requestId) failCard('avisos', 'Avisos INMET indisponíveis no momento.'); return; }
      fetchShared('inmet-avisos', inmetUrl, true).then(function (json) {
        var all = ((json && json.hoje) || []).concat((json && json.futuro) || []);
        var mine = all.filter(function (a) {
          return String(a.geocodes || '').split(',').indexOf(ibge) > -1;
        }).map(function (a) {
          var ini = a.data_inicio ? String(a.data_inicio).slice(0, 10).split('-').reverse().join('/') : '';
          var fim = a.data_fim ? String(a.data_fim).slice(0, 10).split('-').reverse().join('/') : '';
          return { titulo: a.descricao, severidade: a.severidade, cor: a.aviso_cor,
            periodo: ini + (a.hora_inicio ? ' ' + a.hora_inicio : '') + ' até ' + fim + (a.hora_fim ? ' ' + a.hora_fim : ''),
            risco: a.riscos && a.riscos[0] };
        });
        show(mine, 'INMET (via proxy)');
      }).catch(function () {
        if (id === state.requestId) failCard('avisos', 'Avisos INMET indisponíveis no momento.');
      });
    }
    if (!radarUrl) { viaInmet(); return; }
    fetchShared('radar-alertas-rs', radarUrl, false).then(function (json) {
      var mine = ((json && json.alertas) || []).filter(function (a) {
        return (a.geocodes || []).map(String).indexOf(ibge) > -1;
      }).map(function (a) {
        return { titulo: a.evento, severidade: a.severidade,
          periodo: (a.inicio || '') + ' até ' + (a.fim || ''),
          risco: a.riscos && a.riscos[0] ? a.riscos[0] : (a.descricao || '') };
      });
      show(mine, 'INMET via RadarMeteorológico (terceiro não oficial)');
    }).catch(viaInmet);
  }

  function cemadenTime(v) {
    var m = String(v || '').match(/^(\d{2})\/(\d{2})\/(\d{2}) (\d{2}):(\d{2})/);
    if (!m) return null;
    return Date.UTC(2000 + Number(m[3]), Number(m[2]) - 1, Number(m[1]), Number(m[4]), Number(m[5]));
  }

  function renderCemaden(d, id) {
    var url = d.url_cemaden_chuva_rs;
    if (!url) { failCard('cemaden', 'Chuva medida indisponível.'); return; }
    fetchShared('cemaden-rs', url, true).then(function (json) {
      if (id !== state.requestId) return;
      var ibge = String(d.atr_ibge_codigo_cidade || '');
      var now = Date.now();
      var rows = (Array.isArray(json) ? json : []).filter(function (r) {
        var t = cemadenTime(r.datahoraUltimovalor);
        return String(r.codibge) === ibge && t && (now - t) < 2 * 3600000 && (now - t) > -3600000;
      });
      if (!rows.length) { failCard('cemaden', 'Sem pluviômetro CEMADEN fresco nesta cidade.'); return; }
      rows.sort(function (a, b) { return (Number(b.acc24hr) || 0) - (Number(a.acc24hr) || 0); });
      var r = rows[0];
      var t = new Date(cemadenTime(r.datahoraUltimovalor));
      var when = t.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: TZ });
      function acc(v) { return v == null || v === '-' ? '--' : num(v, 1); }
      setCard('cemaden',
        '<div class="metric-grid">' +
          metricCell('1h', acc(r.acc1hr), 'mm') +
          metricCell('6h', acc(r.acc6hr), 'mm') +
          metricCell('24h', acc(r.acc24hr), 'mm') +
          metricCell('72h', acc(r.acc72hr), 'mm') +
        '</div>' +
        '<p class="card-note">' + esc(r.nomeestacao || 'Estação') + ' · medido ' + esc(when) + ' (BRT)</p>');
    }).catch(function () {
      if (id === state.requestId) failCard('cemaden', 'Chuva medida indisponível no momento.');
    });
  }

  function renderEnsemble(d, id) {
    var url = d.url_openmeteo_ensemble;
    if (!url) { failCard('ensemble', 'Ensemble indisponível.'); return; }
    if (url.indexOf('timezone=') === -1) url += '&timezone=America%2FSao_Paulo';
    fetchJson(url).then(function (json) {
      if (id !== state.requestId) return;
      var hourly = (json && json.hourly) || {};
      var times = hourly.time || [];
      var members = Object.keys(hourly).filter(function (k) { return k.indexOf('temperature_2m_member') === 0; });
      if (!times.length || !members.length) { failCard('ensemble', 'Ensemble indisponível.'); return; }
      var nowIso = new Date().toLocaleString('sv-SE', { timeZone: TZ }).replace(' ', 'T').slice(0, 13);
      var start = times.findIndex(function (t) { return String(t).slice(0, 13) >= nowIso; });
      if (start < 0) start = 0;
      var rows = [];
      for (var i = start; i < Math.min(start + 12, times.length); i += 3) {
        var vals = members.map(function (k) { return Number(hourly[k][i]); }).filter(function (v) { return !isNaN(v); }).sort(function (a, b) { return a - b; });
        if (!vals.length) continue;
        rows.push({ hora: String(times[i]).slice(11, 16), min: vals[0], max: vals[vals.length - 1], med: vals[Math.floor(vals.length / 2)] });
      }
      if (!rows.length) { failCard('ensemble', 'Ensemble indisponível.'); return; }
      setCard('ensemble',
        '<div class="agro-list">' + rows.map(function (r) {
          return '<div class="agro-row"><span>' + esc(r.hora) + '</span><b>' + num(r.min, 1) + '–' + num(r.max, 1) + ' <small>°C · mediana ' + num(r.med, 1) + '</small></b></div>';
        }).join('') + '</div>' +
        '<p class="card-note">Faixa entre ' + members.length + ' membros do modelo · faixa larga = previsão menos certa</p>');
    }).catch(function () {
      if (id === state.requestId) failCard('ensemble', 'Ensemble indisponível no momento.');
    });
  }


  /* ------------------------------------- consenso / raios / ana / historico -- */
  function renderConsenso(d, id) {
    var lat = Number(d.atr_cidade_lat), lon = Number(d.atr_cidade_lon);
    var models = [
      ['ecmwf_ifs025', 'IFS'], ['ecmwf_aifs025_single', 'AIFS-IA'], ['gfs_seamless', 'GFS'],
      ['icon_seamless', 'ICON'], ['jma_seamless', 'JMA'], ['gem_seamless', 'GEM']
    ];
    var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon +
      '&daily=temperature_2m_max&timezone=America%2FSao_Paulo&forecast_days=4&models=' +
      models.map(function (m) { return m[0]; }).join(',');
    fetchJson(url).then(function (json) {
      if (id !== state.requestId) return;
      var daily = (json && json.daily) || {}, times = daily.time || [];
      var rows = [];
      for (var i = 0; i < times.length; i++) {
        var vals = models.map(function (m) {
          var arr = daily['temperature_2m_max_' + m[0]] || [];
          return { nome: m[1], v: Number(arr[i]) };
        }).filter(function (x) { return !isNaN(x.v); }).sort(function (x, y) { return x.v - y.v; });
        if (vals.length < 3) continue;
        var med = vals[Math.floor(vals.length / 2)].v;
        var spread = vals[vals.length - 1].v - vals[0].v;
        var label = i === 0 ? 'Hoje' : new Date(times[i] + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });
        rows.push('<div class="agro-row"><span>' + esc(label) + '</span><b>' +
          num(vals[0].v, 1) + '–' + num(vals[vals.length - 1].v, 1) + ' <small>°C máx · mediana ' + num(med, 1) +
          ' · divergência ' + num(spread, 1) + ' °C</small></b></div>');
      }
      if (!rows.length) { failCard('consenso', 'Consenso entre modelos indisponível.'); return; }
      setCard('consenso', '<div class="agro-list">' + rows.join('') + '</div>' +
        '<p class="card-note">Máxima de cada modelo (IFS, AIFS-IA, GFS, ICON, JMA, GEM) · divergência larga = modelos discordando</p>');
    }).catch(function () {
      if (id === state.requestId) failCard('consenso', 'Consenso entre modelos indisponível no momento.');
    });
  }

  function renderRaios(d, id) {
    var bucket = Math.floor(Date.now() / 300000);
    var url = 'https://cdn.star.nesdis.noaa.gov/GOES19/GLM/SECTOR/ssa/EXTENT3/900x540.jpg?t=' + bucket;
    setCard('raios',
      '<img class="radar-img" alt="Mapa regional da América do Sul com densidade de raios detectada pelo satélite GOES-19" loading="lazy" src="' + esc(url) + '">' +
      '<p class="card-note">Imagem regional do sul da América do Sul, não é recorte do município · quadro a cada 5 min, com atraso de cerca de 25 min · horário no rodapé da imagem · crédito CIRA/NOAA</p>');
    var img = $('#card-raios img');
    if (img) img.addEventListener('error', function () {
      if (id === state.requestId) failCard('raios', 'Imagem de raios indisponível no momento.');
    });
  }

  function xmlRows(text, tag) {
    var doc = new DOMParser().parseFromString(text, 'text/xml');
    return Array.prototype.slice.call(doc.getElementsByTagName(tag)).map(function (node) {
      var row = {};
      Array.prototype.forEach.call(node.children, function (child) { row[child.tagName] = child.textContent; });
      return row;
    });
  }

  function renderAna(d, id) {
    var lat = Number(d.atr_cidade_lat), lon = Number(d.atr_cidade_lon);
    var listUrl = 'https://telemetriaws1.ana.gov.br/ServiceANA.asmx/ListaEstacoesTelemetricas?statusEstacoes=0&origem=0';
    fetchSharedText('ana-estacoes', listUrl).then(function (text) {
      var stations = xmlRows(text, 'Table').filter(function (s) {
        return /-RS$/.test(String(s['Municipio-UF'] || '').trim());
      }).map(function (s) {
        s._km = haversine(lat, lon, Number(s.Latitude), Number(s.Longitude));
        return s;
      }).filter(function (s) { return !isNaN(s._km); }).sort(function (x, y) { return x._km - y._km; }).slice(0, 3);
      if (!stations.length) throw new Error('sem estação');
      function fmtDate(t) {
        return String(t.getDate()).padStart(2, '0') + '/' + String(t.getMonth() + 1).padStart(2, '0') + '/' + t.getFullYear();
      }
      function tryStation(i) {
        if (i >= stations.length) throw new Error('sem dado fresco');
        var s = stations[i];
        var url = 'https://telemetriaws1.ana.gov.br/ServiceANA.asmx/DadosHidrometeorologicos?codEstacao=' +
          encodeURIComponent(s.CodEstacao) + '&dataInicio=' + fmtDate(new Date(Date.now() - 86400000)) +
          '&dataFim=' + fmtDate(new Date(Date.now() + 86400000));
        return fetchText(url, 20000).then(function (body) {
          var rows = xmlRows(body, 'DadosHidrometereologicos');
          var last = rows[0];
          if (!last || last.Nivel === '' || last.Nivel == null) return tryStation(i + 1);
          var when = new Date(String(last.DataHora).replace(' ', 'T'));
          if (isNaN(when) || Date.now() - when.getTime() > 6 * 3600000) return tryStation(i + 1);
          return { s: s, last: last, when: when };
        }).catch(function () { return tryStation(i + 1); });
      }
      return tryStation(0);
    }).then(function (res) {
      if (id !== state.requestId) return;
      var s = res.s, last = res.last;
      var cells = metricCell('Nível', num(last.Nivel, 0), 'cm');
      if (last.Chuva !== '' && last.Chuva != null) cells += metricCell('Chuva da leitura', num(last.Chuva, 1), 'mm');
      if (last.Vazao !== '' && last.Vazao != null) cells += metricCell('Vazão', num(last.Vazao, 1), 'm³/s');
      setCard('ana', '<div class="metric-grid">' + cells + '</div>' +
        '<p class="card-note">' + esc(s.NomeEstacao || 'Estação ANA') +
        (s.NomeRio ? ' · ' + esc(s.NomeRio) : '') + ' · a ' + num(s._km, 1) + ' km · leitura ' +
        esc(res.when.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })) + '</p>');
    }).catch(function () {
      if (id === state.requestId) failCard('ana', 'Telemetria ANA indisponível ou sem leitura fresca perto daqui.');
    });
  }

  function renderHistorico(d, id) {
    var lat = Number(d.atr_cidade_lat), lon = Number(d.atr_cidade_lon);
    var today = new Date(new Date().toLocaleString('en-US', { timeZone: TZ }));
    var years = [1, 2, 3, 4, 5];
    function dayStr(yearsAgo) {
      var t = new Date(today.getFullYear() - yearsAgo, today.getMonth(), today.getDate());
      return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
    }
    var key = 'vc-hist-' + lat.toFixed(2) + ',' + lon.toFixed(2) + '-' + dayStr(0);
    if (!sharedCache[key]) {
      sharedCache[key] = Promise.all(years.map(function (y) {
        var day = dayStr(y);
        var url = 'https://weather.visualcrossing.com/VisualCrossingWebServices/rest/services/timeline/' +
          lat + ',' + lon + '/' + day + '/' + day +
          '?unitGroup=metric&include=days&elements=datetime,tempmax,tempmin,precip&contentType=json&appid=api-clima-rs';
        return fetchJson(url, 15000).then(function (json) {
          var day0 = json && json.days && json.days[0];
          return day0 ? { ano: today.getFullYear() - y, max: day0.tempmax, min: day0.tempmin, chuva: day0.precip } : null;
        }).catch(function () { return null; });
      })).then(function (rows) {
        var ok = rows.filter(Boolean);
        if (!ok.length) throw new Error('sem histórico');
        return ok;
      }).catch(function (e) { delete sharedCache[key]; throw e; });
    }
    sharedCache[key].then(function (rows) {
      if (id !== state.requestId) return;
      setCard('historico', '<div class="agro-list">' + rows.map(function (r) {
        return '<div class="agro-row"><span>' + r.ano + '</span><b>' + num(r.min, 1) + '–' + num(r.max, 1) +
          ' <small>°C · chuva ' + num(r.chuva, 1) + ' mm</small></b></div>';
      }).join('') + '</div>' +
        '<p class="card-note">Mesma data em anos anteriores, dado histórico — não é previsão · crédito Visual Crossing</p>');
    }).catch(function () {
      if (id === state.requestId) failCard('historico', 'Histórico indisponível no momento.');
    });
  }

  function renderGdacs(d, id) {
    var card = $('#card-gdacs');
    if (card) card.hidden = true;
    var lat = Number(d.atr_cidade_lat), lon = Number(d.atr_cidade_lon);
    var from = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
    var to = new Date().toISOString().slice(0, 10);
    var url = 'https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH?eventlist=FL;DR&fromdate=' +
      from + '&todate=' + to + '&alertlevel=red;orange;green';
    fetchShared('gdacs', url, false).then(function (json) {
      if (id !== state.requestId) return;
      var rows = ((json && json.features) || []).filter(function (f) {
        var p = f.properties || {}, c = (f.geometry && f.geometry.coordinates) || [];
        return String(p.iscurrent) === 'true' && c[0] >= -62 && c[0] <= -49 && c[1] >= -35 && c[1] <= -26;
      }).map(function (f) {
        var p = f.properties || {}, c = f.geometry.coordinates;
        var tipo = p.eventtype === 'FL' ? 'Enchente' : 'Seca';
        var km = haversine(lat, lon, Number(c[1]), Number(c[0]));
        return { texto: tipo + ' · ' + esc(p.country || 'região') + ' · alerta ' + esc(String(p.alertlevel || '').toLowerCase()), km: km };
      }).sort(function (x, y) { return x.km - y.km; });
      if (!rows.length) return;
      if (card) card.hidden = false;
      setCard('gdacs', '<div class="agro-list">' + rows.slice(0, 3).map(function (r) {
        return '<div class="agro-row"><span>Evento</span><b>' + r.texto + ' <small>· ponto a ' + num(r.km, 0) + ' km</small></b></div>';
      }).join('') + '</div>' +
        '<p class="card-note">Ponto é referência regional do evento, não confirma impacto neste município · Global Disaster Alert and Coordination System, GDACS</p>');
    }).catch(function () { /* condicional: sem dado, card segue oculto */ });
  }

  function renderSensor(d, id) {
    var card = $('#card-sensor');
    if (card) card.hidden = true;
    var lat = Number(d.atr_cidade_lat), lon = Number(d.atr_cidade_lon);
    var url = 'https://data.sensor.community/airrohr/v1/filter/area=' + lat + ',' + lon + ',50';
    fetchJson(url, 15000).then(function (rows) {
      if (id !== state.requestId || !Array.isArray(rows)) return;
      var now = Date.now(), vals = [], nearKm = Infinity;
      rows.forEach(function (r) {
        var loc = r.location || {};
        var km = haversine(lat, lon, Number(loc.latitude), Number(loc.longitude));
        var when = Date.parse(String(r.timestamp || '').replace(' ', 'T') + 'Z');
        if (isNaN(km) || isNaN(when) || now - when > 3600000) return;
        (r.sensordatavalues || []).forEach(function (v) {
          if (v.value_type !== 'P2') return;
          var pm = Number(v.value);
          if (isNaN(pm) || pm < 0 || pm > 500) return;
          vals.push(pm);
          if (km < nearKm) nearKm = km;
        });
      });
      if (vals.length < 3) return;
      vals.sort(function (x, y) { return x - y; });
      var med = vals[Math.floor(vals.length / 2)];
      if (card) card.hidden = false;
      setCard('sensor', '<div class="metric-grid">' + metricCell('PM2.5 mediano', num(med, 1), 'µg/m³') + '</div>' +
        '<p class="card-note">Mediana de ' + vals.length + ' sensores cidadãos num raio de 50 km, o mais próximo a ' +
        num(nearKm, 0) + ' km · sensor cidadão sem calibração oficial</p>');
    }).catch(function () { /* condicional: sem sensor perto, card segue oculto */ });
  }

  function renderRajada(d, id) {
    var url = d.url_openmeteo_rajada_nuvens_pressao;
    if (!url) { failCard('rajada', 'Rajada indisponível.'); return; }
    fetchJson(url).then(function (json) {
      if (id !== state.requestId) return;
      var c = (json && json.current) || {};
      if (c.wind_gusts_10m == null && c.cloud_cover == null) { failCard('rajada', 'Rajada indisponível.'); return; }
      var when = c.time ? esc(String(c.time).replace('T', ' ')) : '';
      setCard('rajada',
        '<div class="metric-grid">' +
          metricCell('Rajada', num(c.wind_gusts_10m, 0), 'km/h') +
          metricCell('Nebulosidade', num(c.cloud_cover, 0), '%') +
        '</div>' +
        (when ? '<p class="card-note">Atualizado ' + when + '</p>' : ''));
    }).catch(function () {
      if (id === state.requestId) failCard('rajada', 'Rajada indisponível no momento.');
    });
  }

  function renderRadar(d, id) {
    var url = d.url_rainviewer_mapas;
    if (!url) { failCard('radar', 'Radar indisponível.'); return; }
    fetchShared('rainviewer', url, false).then(function (json) {
      if (id !== state.requestId) return;
      var frames = (json && json.radar && json.radar.past) || [];
      var host = (json && json.host) || '';
      if (!frames.length || !host) { failCard('radar', 'Radar indisponível no momento.'); return; }
      var lat = Number(d.atr_cidade_lat), lon = Number(d.atr_cidade_lon), z = 7;
      var n = Math.pow(2, z);
      var fx = (lon + 180) / 360 * n;
      var latRad = lat * Math.PI / 180;
      var fy = (1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2 * n;
      var cx = Math.floor(fx), cy = Math.floor(fy);
      // Posição exata do município dentro da grade 3x3 de tiles (em %).
      var mx = ((fx - (cx - 1)) / 3 * 100).toFixed(2), my = (((fy - (cy - 1)) / 3 - 0.125) / 0.75 * 100).toFixed(2);
      var cityName = ($('#city-name') && $('#city-name').textContent) || 'Município';
      function baseTile(tx, ty) { return 'https://tile.openstreetmap.org/' + z + '/' + tx + '/' + ty + '.png'; }
      function radarTile(f, tx, ty) { return host + f.path + '/256/' + z + '/' + tx + '/' + ty + '/2/1_1.png'; }
      var last = frames[frames.length - 1];
      var when = new Date(last.time * 1000).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
      var tiles = '';
      for (var dy = -1; dy <= 1; dy++) {
        for (var dx = -1; dx <= 1; dx++) {
          var left = ((dx + 1) / 3 * 100).toFixed(4), top = (((dy + 1) / 3 - 0.125) / 0.75 * 100).toFixed(4);
          var pos = 'left:' + left + '%;top:' + top + '%';
          tiles += '<img class="radar-tile" alt="" loading="lazy" style="' + pos + '" src="' + esc(baseTile(cx + dx, cy + dy)) + '" onerror="this.style.visibility=\'hidden\'">';
          tiles += '<img class="radar-tile radar-overlay" data-radar-tile="' + (cx + dx) + '/' + (cy + dy) + '" alt="" loading="lazy" style="' + pos + '" src="' + esc(radarTile(last, cx + dx, cy + dy)) + '" onerror="this.style.visibility=\'hidden\'">';
        }
      }
      setCard('radar',
        '<div class="radar-map" role="img" aria-label="Mapa com radar de chuva próximo a ' + esc(cityName) + '">' + tiles +
        '<span class="radar-marker" style="left:' + mx + '%;top:' + my + '%" aria-hidden="true"></span>' +
        '<span class="radar-marker-label" style="left:' + mx + '%;top:' + my + '%">' + esc(cityName) + '</span></div>' +
        '<p class="card-note">Último quadro ' + esc(when) + ' (BRT) · animação das últimas 2h · radar: <a href="https://www.rainviewer.com" target="_blank" rel="noopener">RainViewer</a> · mapa: © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors</p>');
      var idx = frames.length - 1;
      var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!reduced && frames.length > 1) {
        state.radarTimer = setInterval(function () {
          if (id !== state.requestId || document.hidden) return;
          var imgs = document.querySelectorAll('[data-radar-tile]');
          if (!imgs.length) return;
          idx = (idx + 1) % frames.length;
          imgs.forEach(function (img) {
            var parts = img.getAttribute('data-radar-tile').split('/');
            img.style.visibility = '';
            img.src = radarTile(frames[idx], parts[0], parts[1]);
          });
        }, 900);
      }
    }).catch(function () {
      if (id === state.requestId) failCard('radar', 'Radar indisponível no momento.');
    });
  }

  function renderCamera(d, id) {
    var url = d.url_openeye_cameras;
    if (!url) { failCard('camera', 'Câmeras indisponíveis.'); return; }
    fetchJsonSmart(url).then(function (json) {
      if (id !== state.requestId) return;
      var items = (json && json.items) || [];
      var fresh = items.filter(function (it) {
        return it.last_frame_age_s != null && Number(it.last_frame_age_s) <= 3600 &&
          String(it.category || '').toLowerCase().indexOf('indoor') === -1;
      }).sort(function (a, b) { return (Number(a.distance_km) || 999) - (Number(b.distance_km) || 999); });
      if (!fresh.length) {
        setCard('camera', '<p class="card-note">Sem câmera ao vivo fresca num raio de 50 km. Nenhuma imagem velha é exibida.</p>');
        return;
      }
      var c = fresh[0];
      var view = c.view && c.view.url;
      setCard('camera',
        '<div class="geo-rows">' +
          '<div class="geo-row"><span>Câmera</span><b>' + esc(c.title || 'Câmera próxima') + '</b></div>' +
          '<div class="geo-row"><span>Distância</span><b>' + num(c.distance_km, 1) + ' km</b></div>' +
          '<div class="geo-row"><span>Quadro</span><b>há ' + Math.max(1, Math.round(Number(c.last_frame_age_s) / 60)) + ' min</b></div>' +
        '</div>' +
        (view ? '<p class="card-note"><a href="' + esc(view) + '" target="_blank" rel="noopener">Ver na fonte</a> · atribuição da fonte preservada</p>' : ''));
    }).catch(function () {
      if (id === state.requestId) failCard('camera', 'Câmeras indisponíveis no momento.');
    });
  }


  /* ------------------------------------------- leva aprovada 2026-12-19 -- */
  var sharedTextCache = {};
  function fetchSharedText(key, url) {
    if (!sharedTextCache[key]) {
      sharedTextCache[key] = fetchText(url, 25000)
        .catch(function (e) { delete sharedTextCache[key]; throw e; });
    }
    return sharedTextCache[key];
  }

  function renderEstacao(d, id) {
    var url = d.url_inmet_estacao_proxima;
    if (!url) { failCard('estacao', 'Estação INMET indisponível.'); return; }
    fetchJson(url, 15000).then(function (json) {
      if (id !== state.requestId) return;
      var est = (json && json.estacao) || {}, dados = (json && json.dados) || {};
      if (!est.CODIGO) { setCard('estacao', '<p class="card-note">Sem estação automática do INMET para este município.</p>'); return; }
      var cells = '';
      if (dados.TEM_INS != null) cells += metricCell('Temperatura medida', num(dados.TEM_INS, 1), '°C');
      else if (dados.TEM_MAX != null) cells += metricCell('Máxima medida', num(dados.TEM_MAX, 1), '°C');
      if (dados.UMD_INS != null) cells += metricCell('Umidade medida', num(dados.UMD_INS, 0), '%');
      if (dados.CHUVA != null) cells += metricCell('Chuva na hora', num(dados.CHUVA, 1), 'mm');
      if (dados.VEN_VEL != null) cells += metricCell('Vento medido', num(dados.VEN_VEL, 1), 'm/s');
      setCard('estacao',
        (cells ? '<div class="metric-grid">' + cells + '</div>' : '') +
        '<p class="card-note">Estação ' + esc(est.CODIGO) + ' · ' + esc(est.NOME || '') +
        (est.DISTANCIA_EM_KM != null ? ' · a ' + num(est.DISTANCIA_EM_KM, 0) + ' km' : '') +
        (dados.DT_MEDICAO ? ' · medição de ' + esc(String(dados.DT_MEDICAO).split('-').reverse().join('/')) : '') +
        ' · observação oficial, não previsão</p>');
    }).catch(function () {
      if (id !== state.requestId) return;
      setCard('estacao', '<p class="card-note">Sem estação automática do INMET para este município.</p>');
    });
  }

  function renderEventos(d, id) {
    var card = $('#card-eventos');
    if (card) card.hidden = true;
    var lat = Number(d.atr_cidade_lat), lon = Number(d.atr_cidade_lon);
    var usgs = d.url_usgs_terremotos_300km;
    if (usgs && usgs.indexOf('starttime=') === -1) {
      var since = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
      usgs += '&starttime=' + since;
    }
    var eonet = 'https://eonet.gsfc.nasa.gov/api/v3/events?status=open&bbox=' +
      (lon - 4).toFixed(2) + ',' + (lat + 3).toFixed(2) + ',' + (lon + 4).toFixed(2) + ',' + (lat - 3).toFixed(2);
    Promise.all([
      usgs ? fetchJson(usgs, 15000).catch(function () { return null; }) : Promise.resolve(null),
      fetchJson(eonet, 15000).catch(function () { return null; })
    ]).then(function (res) {
      if (id !== state.requestId) return;
      var rows = [];
      ((res[0] && res[0].features) || []).forEach(function (f) {
        var p = f.properties || {};
        rows.push('Terremoto magnitude ' + num(p.mag, 1) + ' · ' + esc(p.place || 'perto daqui'));
      });
      ((res[1] && res[1].events) || []).forEach(function (ev) {
        rows.push(esc(ev.title || 'Evento natural aberto'));
      });
      if (!rows.length) return;
      if (card) card.hidden = false;
      setCard('eventos', '<div class="agro-list">' + rows.slice(0, 4).map(function (r) {
        return '<div class="agro-row"><span>Evento</span><b>' + r + '</b></div>';
      }).join('') + '</div><p class="card-note">Só aparece quando há evento aberto num raio de 300 km / região</p>');
    });
  }

  function renderNowcasting(d, id) {
    var url = d.url_cptec_nowcasting_chuva_intensa_24h_png;
    if (!url) { failCard('nowcasting', 'Mapa CPTEC indisponível.'); return; }
    setCard('nowcasting',
      '<div class="nowcasting-crop"><img class="nowcasting-img" alt="Recorte do Rio Grande do Sul no mapa de previsão de chuva intensa nas próximas 24 horas, CPTEC/INPE" loading="lazy" src="' + esc(url) + '"></div>' +
      '<p class="card-note">Recorte do Rio Grande do Sul do mapa CPTEC/INPE · legenda e validade na imagem · imagem oficial, sem animação</p>');
    var img = $('#card-nowcasting img');
    if (img) {
      img.addEventListener('load', function () {
        // Recorte medido na imagem 1396x2000; se a fonte mudar a
        // proporção, mostra a imagem inteira em vez de recortar errado.
        if (img.naturalWidth && Math.abs(img.naturalWidth / img.naturalHeight - 1396 / 2000) > 0.02) {
          img.parentNode.classList.add('nowcasting-full');
        }
      });
      img.addEventListener('error', function () {
        if (id === state.requestId) failCard('nowcasting', 'Mapa CPTEC indisponível no momento.');
      });
    }
  }

  function renderQueimadas(d, id) {
    var base = d.url_cptec_inpe_queimadas;
    if (!base) { failCard('queimadas', 'Focos de calor indisponíveis.'); return; }
    function fileFor(daysAgo) {
      var t = new Date(Date.now() - daysAgo * 86400000);
      var s = t.toLocaleDateString('sv-SE', { timeZone: TZ }).replace(/-/g, '');
      return base.replace(/\/?$/, '/') + 'focos_diario_br_' + s + '.csv';
    }
    function load(daysAgo) {
      return fetchSharedText('queimadas-' + daysAgo, fileFor(daysAgo))
        .catch(function (e) { if (daysAgo < 1) return load(1); throw e; })
        .then(function (csv) { return { csv: csv, daysAgo: daysAgo }; });
    }
    load(0).then(function (res) {
      if (id !== state.requestId) return;
      var lines = res.csv.split('\n');
      var head = lines[0].split(',');
      var iLat = head.indexOf('lat'), iLon = head.indexOf('lon'),
          iMun = head.indexOf('municipio'), iUf = head.indexOf('estado_id');
      var lat = Number(d.atr_cidade_lat), lon = Number(d.atr_cidade_lon);
      var rs = 0, near = null, nearKm = Infinity;
      for (var i = 1; i < lines.length; i++) {
        if (!lines[i]) continue;
        var cols = lines[i].split(',');
        if (String(cols[iUf]).trim() !== '43') continue;
        rs++;
        var km = haversine(lat, lon, Number(cols[iLat]), Number(cols[iLon]));
        if (km < nearKm) { nearKm = km; near = cols[iMun]; }
      }
      setCard('queimadas',
        '<div class="metric-grid">' + metricCell('Focos no RS', nf0.format(rs), 'hoje') + '</div>' +
        '<p class="card-note">' + (rs === 0
          ? 'Nenhum foco de calor detectado no RS no arquivo do dia — zero é o dado.'
          : 'Foco mais próximo: ' + esc(String(near || '').trim()) + ', a ' + num(nearKm, 0) + ' km') +
        (res.daysAgo ? ' · arquivo de ontem, o de hoje ainda não saiu' : '') + '</p>');
    }).catch(function () {
      if (id === state.requestId) failCard('queimadas', 'Focos de calor indisponíveis no momento.');
    });
  }

  function renderIoc(d, id) {
    var url = d.url_ioc_nivel_mar;
    if (!url) { failCard('ioc', 'Nível do mar indisponível.'); return; }
    url = url.replace(/^http:/, 'https:');
    var code = (url.match(/code=([^&]+)/) || [])[1] || '';
    fetchJson(url, 20000).then(function (json) {
      if (id !== state.requestId) return;
      var rows = (Array.isArray(json) ? json : []).filter(function (r) { return r.slevel != null; });
      if (!rows.length) { failCard('ioc', 'Nível do mar indisponível no momento.'); return; }
      var last = rows[rows.length - 1];
      var hourAgo = rows[Math.max(0, rows.length - 61)];
      var trend = Number(last.slevel) - Number(hourAgo.slevel);
      setCard('ioc',
        '<div class="metric-grid">' +
          metricCell('Nível', num(last.slevel, 1), 'm') +
          metricCell('Variação 1h', (trend > 0 ? '+' : '') + num(trend * 100, 0), 'cm') +
        '</div>' +
        '<p class="card-note">Estação IOC ' + esc(code) + ' · última leitura ' + esc(String(last.stime || '').slice(0, 16)) + ' UTC · referência local da estação</p>');
    }).catch(function () {
      if (id === state.requestId) failCard('ioc', 'Nível do mar indisponível no momento.');
    });
  }

  function renderSeasonal(d, id) {
    var lat = d.atr_cidade_lat, lon = d.atr_cidade_lon;
    var url = 'https://seasonal-api.open-meteo.com/v1/seasonal?latitude=' + lat + '&longitude=' + lon +
      '&daily=temperature_2m_mean&forecast_days=180';
    fetchJson(url, 20000).then(function (json) {
      if (id !== state.requestId) return;
      var daily = (json && json.daily) || {};
      var members = Object.keys(daily).filter(function (k) { return k.indexOf('temperature_2m_mean_member') === 0; });
      var times = daily.time || [];
      if (!members.length || !times.length) { failCard('seasonal', 'Tendência sazonal indisponível.'); return; }
      function meanRange(a, b) {
        var sum = 0, n = 0;
        members.forEach(function (k) {
          for (var i = a; i < Math.min(b, times.length); i++) {
            var v = Number(daily[k][i]);
            if (!isNaN(v)) { sum += v; n++; }
          }
        });
        return n ? sum / n : null;
      }
      setCard('seasonal',
        '<div class="metric-grid">' +
          metricCell('Próximos 30 dias', num(meanRange(0, 30), 1), '°C média') +
          metricCell('30–90 dias', num(meanRange(30, 90), 1), '°C média') +
          metricCell('90–180 dias', num(meanRange(90, 180), 1), '°C média') +
        '</div>' +
        '<p class="card-note">Média de ' + members.length + ' membros do modelo sazonal · tendência de meses, habilidade baixa — não é previsão do dia</p>');
    }).catch(function () {
      if (id === state.requestId) failCard('seasonal', 'Tendência sazonal indisponível no momento.');
    });
  }

  function renderNasa(d, id) {
    var url = d.url_nasa_power_daily;
    if (!url) { failCard('nasa', 'Histórico NASA indisponível.'); return; }
    fetchJson(url, 25000).then(function (json) {
      if (id !== state.requestId) return;
      var params = (json && json.properties && json.properties.parameter) || {};
      function series(key) {
        var obj = params[key] || {};
        return Object.keys(obj).sort().filter(function (k) { return Number(obj[k]) > -900; })
          .map(function (k) { return { date: k, value: Number(obj[k]) }; });
      }
      var temp = series('T2M'), rain = series('PRECTOTCORR'), rad = series('ALLSKY_SFC_SW_DWN');
      if (!temp.length) { failCard('nasa', 'Histórico NASA indisponível no momento.'); return; }
      function avg(rows) { return rows.reduce(function (s, r) { return s + r.value; }, 0) / rows.length; }
      var last30 = temp.slice(-30), rain30 = rain.slice(-30), rad30 = rad.slice(-30);
      var lastDate = temp[temp.length - 1].date;
      var when = lastDate.slice(6, 8) + '/' + lastDate.slice(4, 6) + '/' + lastDate.slice(0, 4);
      setCard('nasa',
        '<div class="metric-grid">' +
          metricCell('Temp. média 30d', num(avg(last30), 1), '°C') +
          metricCell('Chuva 30d', num(rain30.reduce(function (s, r) { return s + r.value; }, 0), 0), 'mm') +
          (rad30.length ? metricCell('Radiação média', num(avg(rad30), 1), 'kWh/m²·dia') : '') +
        '</div>' +
        '<p class="card-note">Histórico observado até ' + when + ' · a NASA POWER publica com alguns dias de atraso, nunca é o tempo de hoje</p>');
    }).catch(function () {
      if (id === state.requestId) failCard('nasa', 'Histórico NASA indisponível no momento.');
    });
  }

  function renderNatureza(d, id) {
    var lat = Number(d.atr_cidade_lat), lon = Number(d.atr_cidade_lon);
    var url = 'https://api.inaturalist.org/v1/observations?nelat=' + (lat + 0.5) + '&nelng=' + (lon + 0.5) +
      '&swlat=' + (lat - 0.5) + '&swlng=' + (lon - 0.5) + '&per_page=5&order_by=observed_on&locale=pt-BR';
    fetchJson(url, 20000).then(function (json) {
      if (id !== state.requestId) return;
      var rows = (json && json.results) || [];
      if (!rows.length) { setCard('natureza', '<p class="card-note">Sem observações recentes registradas por perto.</p>'); return; }
      setCard('natureza', '<div class="agro-list">' + rows.slice(0, 4).map(function (r) {
        var name = (r.taxon && (r.taxon.preferred_common_name || r.taxon.name)) || r.species_guess || 'Espécie registrada';
        var when = r.observed_on ? String(r.observed_on).split('-').reverse().join('/') : '';
        return '<div class="agro-row"><span>' + esc(when) + '</span><b>' + esc(name) + '</b></div>';
      }).join('') + '</div><p class="card-note">Observações da comunidade num raio aproximado de 50 km · iNaturalist</p>');
    }).catch(function () {
      if (id === state.requestId) failCard('natureza', 'Observações de natureza indisponíveis no momento.');
    });
  }

  function renderIss(d, id) {
    var url = d.url_iss_posicao;
    if (!url) { failCard('iss', 'Posição da ISS indisponível.'); return; }
    fetchJson(url, 15000).then(function (json) {
      if (id !== state.requestId) return;
      if (!json || json.latitude == null) { failCard('iss', 'Posição da ISS indisponível no momento.'); return; }
      var km = haversine(Number(d.atr_cidade_lat), Number(d.atr_cidade_lon), Number(json.latitude), Number(json.longitude));
      var radius = Number(json.footprint) / 2;
      var inside = km <= radius;
      setCard('iss',
        '<div class="metric-grid">' +
          metricCell('Distância', nf0.format(Math.round(km)), 'km') +
          metricCell('Altitude', nf0.format(Math.round(Number(json.altitude))), 'km') +
          metricCell('Velocidade', nf0.format(Math.round(Number(json.velocity))), 'km/h') +
        '</div>' +
        '<p class="card-note">' + (inside
          ? 'A ISS está dentro do círculo de visibilidade geométrica desta cidade agora.'
          : 'A ISS está fora do círculo de visibilidade desta cidade agora.') +
        ' Posição em tempo real; visibilidade geométrica não garante avistamento a olho nu.</p>');
    }).catch(function () {
      if (id === state.requestId) failCard('iss', 'Posição da ISS indisponível no momento.');
    });
  }

  /* ------------------------------------------- leva aprovada 2026-12-20 b -- */
  function tileMapHtml(d, z, overlayUrl, opacity, label) {
    var lat = Number(d.atr_cidade_lat), lon = Number(d.atr_cidade_lon);
    var n = Math.pow(2, z);
    var fx = (lon + 180) / 360 * n;
    var latRad = lat * Math.PI / 180;
    var fy = (1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2 * n;
    var cx = Math.floor(fx), cy = Math.floor(fy);
    var mx = ((fx - (cx - 1)) / 3 * 100).toFixed(2), my = (((fy - (cy - 1)) / 3 - 0.125) / 0.75 * 100).toFixed(2);
    var cityName = ($('#city-name') && $('#city-name').textContent) || 'Município';
    var tiles = '';
    for (var dy = -1; dy <= 1; dy++) {
      for (var dx = -1; dx <= 1; dx++) {
        var left = ((dx + 1) / 3 * 100).toFixed(4), top = (((dy + 1) / 3 - 0.125) / 0.75 * 100).toFixed(4);
        var pos = 'left:' + left + '%;top:' + top + '%';
        tiles += '<img class="radar-tile" alt="" loading="lazy" style="' + pos + '" src="https://tile.openstreetmap.org/' +
          z + '/' + (cx + dx) + '/' + (cy + dy) + '.png" onerror="this.style.visibility=\'hidden\'">';
        tiles += '<img class="radar-tile radar-overlay" alt="" loading="lazy" style="' + pos + ';opacity:' + opacity +
          '" src="' + esc(overlayUrl(cx + dx, cy + dy)) + '" onerror="this.style.visibility=\'hidden\'">';
      }
    }
    return '<div class="radar-map" role="img" aria-label="' + esc(label) + ' próximo a ' + esc(cityName) + '">' + tiles +
      '<span class="radar-marker" style="left:' + mx + '%;top:' + my + '%" aria-hidden="true"></span>' +
      '<span class="radar-marker-label" style="left:' + mx + '%;top:' + my + '%">' + esc(cityName) + '</span></div>';
  }

  function renderGoes(d, id) {
    var bucket = Math.floor(Date.now() / 600000);
    var url = 'https://cdn.star.nesdis.noaa.gov/GOES19/ABI/SECTOR/ssa/GEOCOLOR/900x540.jpg?t=' + bucket;
    setCard('goes',
      '<img class="radar-img" alt="Imagem de satélite GOES-19 do sul da América do Sul, nuvens em cor verdadeira de dia e infravermelho à noite" loading="lazy" src="' + esc(url) + '">' +
      '<p class="card-note">Imagem regional do sul da América do Sul, não é recorte do município · atualiza a cada 10 min com atraso de cerca de 15–25 min · horário UTC no rodapé da imagem · NOAA/NESDIS/STAR, GOES-19 ABI GeoColor</p>');
    var img = $('#card-goes img');
    if (img) img.addEventListener('error', function () {
      if (id === state.requestId) failCard('goes', 'Imagem GOES-19 indisponível no momento.');
    });
  }

  function renderSatelite(d, id) {
    var day = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    var html = tileMapHtml(d, 7, function (x, y) {
      return 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_NOAA21_CorrectedReflectance_TrueColor/default/' +
        day + '/GoogleMapsCompatible_Level9/7/' + y + '/' + x + '.jpg';
    }, 0.9, 'Imagem de satélite em cor verdadeira');
    setCard('satelite', html +
      '<p class="card-note">Passagem diurna de ' + esc(day.split('-').reverse().join('/')) +
      ' (ontem, a de hoje ainda não foi publicada) · imagem de satélite, nuvens aparecem brancas · NASA GIBS/ESDIS, VIIRS NOAA-21 · mapa: © OpenStreetMap contributors</p>');
  }

  function renderNo2(d, id) {
    var html = tileMapHtml(d, 6, function (x, y) {
      return 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/TROPOMI_L2_Nitrogen_Dioxide_Tropospheric_Column/default/default/GoogleMapsCompatible_Level6/6/' + y + '/' + x + '.png';
    }, 0.72, 'Mapa da coluna de dióxido de nitrogênio');
    setCard('no2', html +
      '<p class="card-note">Coluna troposférica diária de NO₂ (passagem ~13:30, atraso de 1–2 dias), resolução regional — não é concentração ao nível da rua; área sem cor pode ser nuvem bloqueando a leitura, não ar limpo · NASA GIBS/ESDIS, ESA/Copernicus Sentinel-5P TROPOMI · mapa: © OpenStreetMap contributors</p>');
  }

  function renderOpenSense(d, id) {
    var card = $('#card-opensense');
    if (card) card.hidden = true;
    var lat = Number(d.atr_cidade_lat), lon = Number(d.atr_cidade_lon);
    var url = 'https://api.opensensemap.org/boxes?near=' + lat + ',' + lon + '&maxDistance=50000&exposure=outdoor';
    fetchJson(url, 15000).then(function (boxes) {
      if (!Array.isArray(boxes) || !boxes.length) return null;
      var near = boxes.map(function (b) {
        b._km = haversine(lat, lon, Number(b.latitude), Number(b.longitude));
        return b;
      }).filter(function (b) { return !isNaN(b._km) && b._km <= 50; })
        .sort(function (x, y) { return x._km - y._km; }).slice(0, 5);
      if (!near.length) return null;
      return Promise.all(near.map(function (b) {
        return fetchJson('https://api.opensensemap.org/boxes/' + encodeURIComponent(b.id), 15000)
          .then(function (detail) { detail._km = b._km; return detail; })
          .catch(function () { return null; });
      }));
    }).then(function (details) {
      if (id !== state.requestId || !details) return;
      var now = Date.now(), best = null;
      details.filter(Boolean).forEach(function (detail) {
        var pm25 = null, pm10 = null, when = null;
        (detail.sensors || []).forEach(function (s) {
          var m = s.lastMeasurement;
          if (!m || m.value == null) return;
          var t = Date.parse(m.createdAt);
          if (isNaN(t) || now - t > 3600000) return;
          var v = Number(m.value);
          if (isNaN(v) || v < 0 || v > 500) return;
          if (s.title === 'PM2.5') { pm25 = v; when = t; }
          if (s.title === 'PM10') pm10 = v;
        });
        if (pm25 == null || pm25 === 0) return;
        if (pm10 != null && pm25 > pm10) return;
        if (!best || detail._km < best.km) {
          best = { name: detail.name || 'Estação comunitária', km: detail._km, pm25: pm25, pm10: pm10, when: when };
        }
      });
      if (!best) return;
      if (card) card.hidden = false;
      var cells = metricCell('PM2.5', num(best.pm25, 1), 'µg/m³');
      if (best.pm10 != null) cells += metricCell('PM10', num(best.pm10, 1), 'µg/m³');
      setCard('opensense', '<div class="metric-grid">' + cells + '</div>' +
        '<p class="card-note">' + esc(best.name) + ' · a ' + num(best.km, 0) + ' km · leitura ' +
        esc(new Date(best.when).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: TZ })) +
        ' · sensor comunitário de baixo custo, indicativo, sem calibração oficial · openSenseMap</p>');
    }).catch(function () { /* condicional: sem estação perto, card segue oculto */ });
  }


  /* --------------------------------------------------------------- sources -- */
  var SOURCE_GROUPS = [
    { title: 'Clima RS · ANA', keys: ['url_clima_rs_v1_ana_cotas', 'url_ana_hidro'] },
    { title: 'SNIRH · ANA (estações)', keys: ['url_snirh_estacoes_fluviometricas', 'url_snirh_estacoes_pluviometricas', 'url_snirh_estacoes_qualidade_agua'] },
    { title: 'Open-Meteo', keys: ['url_openmeteo_previsao_7d', 'url_openmeteo_qualidade_ar', 'url_openmeteo_radiacao', 'url_openmeteo_solo', 'url_openmeteo_agro', 'url_openmeteo_solar', 'url_openmeteo_marine', 'url_openmeteo_flood', 'url_openmeteo_ensemble', 'url_openmeteo_visibilidade_pressao', 'url_openmeteo_rajada_nuvens_pressao', 'url_openmeteo_elevacao', 'url_openmeteo_geocoding'] },
    { title: 'OpenStreetMap', keys: ['url_openstreetmap_v1_nominatim'] },
    { title: 'INMET', keys: ['url_inmet_estacao_proxima', 'url_inmet_avisos_rss', 'url_inmet_avisos_ativos', 'url_radarmeteorologico_alertas'] },
    { title: 'Defesa Civil RS', keys: ['url_defesa_civil_rs_mapa', 'url_defesa_civil_rs_docs', 'url_defesa_civil_rs_api'] },
    { title: 'SEMA/FEPAM · RS', keys: ['url_sema_qualidade_ar', 'url_sema_rede_agua', 'url_sema_balneabilidade', 'url_sema_bacia_hidrografica', 'url_sema_enchente_2024'] },
    { title: 'Climabr', keys: ['url_climabr'] },
    { title: 'INPE / CPTEC', keys: ['url_cptec_inpe_previsao', 'url_cptec_inpe_ondas', 'url_cptec_inpe_queimadas'] },
    { title: 'Mapas · CPTEC/INPE (Nowcasting)', keys: ['url_cptec_nowcasting_chuva_intensa_24h_png', 'url_cptec_nowcasting_chuva_intensa_24h_tif', 'url_cptec_nowcasting_chuva_intensa_48h_png', 'url_cptec_nowcasting_chuva_intensa_48h_tif', 'url_cptec_nowcasting_tempo_severo_24h_png', 'url_cptec_nowcasting_tempo_severo_24h_tif', 'url_cptec_nowcasting_tempo_severo_48h_png', 'url_cptec_nowcasting_tempo_severo_48h_tif'] },
    { title: 'Radar / nowcast', keys: ['url_rainviewer_mapas'] },
    { title: 'Câmeras (webcams)', keys: ['url_openeye_cameras'] },
    { title: 'MonitorAr · MMA', keys: ['url_monitorar_ar'] },
    { title: 'CEMADEN', keys: ['url_cemaden_alertas', 'url_cemaden_chuva_rs'] },
    { title: 'Marinha · PAM', keys: ['url_marinha_mares'] },
    { title: 'IOC · Nível do mar', keys: ['url_ioc_nivel_mar'] },
    { title: 'Espaço (global)', keys: ['url_iss_posicao', 'url_nasa_fireballs'] },
    { title: 'Ambiente & sol', keys: ['url_sunrise_sunset'] }
  ];

  var SOURCE_LABELS = {
    url_clima_rs_v1_ana_cotas: 'Cotas de rios (ANA)',
    url_ana_hidro: 'HidroWeb - estações',
    url_snirh_estacoes_fluviometricas: 'Estações fluviométricas próximas (SNIRH)',
    url_snirh_estacoes_pluviometricas: 'Estações pluviométricas próximas (SNIRH)',
    url_snirh_estacoes_qualidade_agua: 'Estações de qualidade da água próximas (SNIRH)',
    url_openmeteo_previsao_7d: 'Previsão 7 dias',
    url_openmeteo_qualidade_ar: 'Qualidade do ar',
    url_openmeteo_radiacao: 'Radiação solar',
    url_openmeteo_solo: 'Solo & umidade',
    url_openmeteo_agro: 'Agro (ET0)',
    url_openmeteo_solar: 'Irradiância solar',
    url_openmeteo_marine: 'Mar & ondas',
    url_openmeteo_visibilidade_pressao: 'Visibilidade e Pressão',
    url_openmeteo_rajada_nuvens_pressao: 'Rajadas de vento, nebulosidade e pressão (atual)',
    url_openmeteo_elevacao: 'Elevação do terreno (Open-Meteo)',
    url_openmeteo_geocoding: 'Geocodificação do município (Open-Meteo)',
    url_openmeteo_flood: 'Vazão de rios (GloFAS)',
    url_openmeteo_ensemble: 'Ensemble de modelos',
    url_openstreetmap_v1_nominatim: 'Nominatim',
    url_inmet_avisos_rss: 'Avisos meteorológicos (INMET, RSS)',
    url_inmet_avisos_ativos: 'Alertas meteorológicos ativos (INMET, JSON)',
    url_inmet_estacao_proxima: 'Estação INMET mais próxima (observação atual)',
    url_radarmeteorologico_alertas: 'Alertas INMET no RS (RadarMeteorológico)',
    url_defesa_civil_rs_mapa: 'Rede hidrometeorológica estadual (mapa)',
    url_defesa_civil_rs_docs: 'API da rede hidrometeorológica (documentação)',
    url_defesa_civil_rs_api: 'API GraphQL da rede (estações de rio e chuva)',
    url_sema_qualidade_ar: 'Estações de qualidade do ar (SEMA/FEPAM)',
    url_sema_rede_agua: 'Rede de qualidade da água (SEMA/FEPAM)',
    url_sema_balneabilidade: 'Pontos de balneabilidade (SEMA/FEPAM)',
    url_sema_bacia_hidrografica: 'Bacia hidrográfica (SEMA/FEPAM)',
    url_sema_enchente_2024: 'Área atingida pela enchente de 2024 (SEMA/FEPAM)',
    url_climabr: 'Climabr (previsão, ar, dengue, reservatórios)',
    url_cptec_inpe_previsao: 'Previsão 7 dias (CPTEC/INPE)',
    url_cptec_inpe_ondas: 'Ondas e agitação do mar (CPTEC/INPE)',
    url_cptec_inpe_queimadas: 'Focos de queimadas - CSV diário (INPE)',
    url_cptec_nowcasting_chuva_intensa_24h_png: 'Mapa de chuva intensa - previsão 24h (PNG)',
    url_cptec_nowcasting_chuva_intensa_24h_tif: 'Mapa de chuva intensa - previsão 24h (GeoTIFF)',
    url_cptec_nowcasting_chuva_intensa_48h_png: 'Mapa de chuva intensa - previsão 48h (PNG)',
    url_cptec_nowcasting_chuva_intensa_48h_tif: 'Mapa de chuva intensa - previsão 48h (GeoTIFF)',
    url_cptec_nowcasting_tempo_severo_24h_png: 'Mapa de tempo severo - previsão 24h (PNG)',
    url_cptec_nowcasting_tempo_severo_24h_tif: 'Mapa de tempo severo - previsão 24h (GeoTIFF)',
    url_cptec_nowcasting_tempo_severo_48h_png: 'Mapa de tempo severo - previsão 48h (PNG)',
    url_cptec_nowcasting_tempo_severo_48h_tif: 'Mapa de tempo severo - previsão 48h (GeoTIFF)',
    url_rainviewer_mapas: 'Radar/nowcast meteorológico (RainViewer, índice de mapas)',
    url_openeye_cameras: 'Câmeras/webcams próximas (OpenEye, por lat/lon)',
    url_monitorar_ar: 'Qualidade do ar - estações próximas (MonitorAr/MMA)',
    url_cemaden_alertas: 'Alertas de desastres (CEMADEN)',
    url_cemaden_chuva_rs: 'Pluviômetros no RS (CEMADEN)',
    url_marinha_mares: 'Tábua de marés (Marinha/PAM)',
    url_ioc_nivel_mar: 'Nível do mar - estação mais próxima (IOC/UNESCO)',
    url_iss_posicao: 'Posição da ISS (tempo real)',
    url_nasa_fireballs: 'Meteoros/bólidos (NASA CNEOS, global)',
    url_sunrise_sunset: 'Nascer/pôr do sol'
  };

  var SOURCE_FORMATS = {
    url_inmet_avisos_rss: 'RSS',
    url_inmet_avisos_ativos: 'JSON',
    url_inmet_estacao_proxima: 'JSON',
    url_snirh_estacoes_fluviometricas: 'JSON',
    url_snirh_estacoes_pluviometricas: 'JSON',
    url_snirh_estacoes_qualidade_agua: 'JSON',
    url_cptec_inpe_previsao: 'XML',
    url_cptec_inpe_ondas: 'XML',
    url_cptec_inpe_queimadas: 'CSV',
    url_cptec_nowcasting_chuva_intensa_24h_png: 'PNG',
    url_cptec_nowcasting_chuva_intensa_24h_tif: 'GeoTIFF',
    url_cptec_nowcasting_chuva_intensa_48h_png: 'PNG',
    url_cptec_nowcasting_chuva_intensa_48h_tif: 'GeoTIFF',
    url_cptec_nowcasting_tempo_severo_24h_png: 'PNG',
    url_cptec_nowcasting_tempo_severo_24h_tif: 'GeoTIFF',
    url_cptec_nowcasting_tempo_severo_48h_png: 'PNG',
    url_cptec_nowcasting_tempo_severo_48h_tif: 'GeoTIFF',
    url_rainviewer_mapas: 'JSON',
    url_openeye_cameras: 'JSON',
    url_monitorar_ar: 'JSON',
    url_cemaden_alertas: 'JSON',
    url_cemaden_chuva_rs: 'JSON',
    url_marinha_mares: 'APP',
    url_ioc_nivel_mar: 'JSON',
    url_iss_posicao: 'JSON',
    url_nasa_fireballs: 'JSON',
    url_openmeteo_rajada_nuvens_pressao: 'JSON',
    url_openmeteo_elevacao: 'JSON',
    url_openmeteo_geocoding: 'JSON'
  };

  function renderSources(d) {
    var html = SOURCE_GROUPS.map(function (group) {
      var rows = group.keys.filter(function (key) { return !!d[key]; }).map(function (key) {
        return '<a class="link-row" href="' + esc(d[key]) + '" target="_blank" rel="noopener">' +
          ICONS.external +
          '<span class="lr-name">' + esc(SOURCE_LABELS[key] || key) + '</span>' +
          '<span class="lr-go">' + esc(SOURCE_FORMATS[key] || 'JSON') + '</span></a>';
      }).join('');
      if (!rows) return '';
      return '<div class="source-group"><h3>' + esc(group.title) + '</h3><div class="link-list">' + rows + '</div></div>';
    }).join('');

    var lat = Number(d.atr_cidade_lat), lon = Number(d.atr_cidade_lon);
    var extraGroups = [
      { title: 'Satélite · NOAA/NASA', rows: [
        ['Nuvens GOES-19 GeoColor, setor sul (NOAA STAR)', 'https://cdn.star.nesdis.noaa.gov/GOES19/ABI/SECTOR/ssa/GEOCOLOR/900x540.jpg', 'JPG'],
        ['NASA Worldview/GIBS (tiles de satélite)', 'https://worldview.earthdata.nasa.gov/', 'APP']
      ] },
      { title: 'Alertas vizinhos · WMO', rows: [
        ['Avisos Argentina/Chile via WMO SWIC (sem CORS, só link)', 'https://severeweather.wmo.int/', 'APP']
      ] },
      { title: 'Vegetação · NASA', rows: [
        ['NDVI MODIS 250 m no ponto (ORNL DAAC, lento)', 'https://modis.ornl.gov/rst/api/v1/MOD13Q1/subset?latitude=' + lat + '&longitude=' + lon + '&band=250m_16_days_NDVI&kmAboveBelow=0&kmLeftRight=0', 'JSON']
      ] }
    ];
    html += extraGroups.map(function (group) {
      var rows = group.rows.map(function (r) {
        return '<a class="link-row" href="' + esc(r[1]) + '" target="_blank" rel="noopener">' + ICONS.external +
          '<span class="lr-name">' + esc(r[0]) + '</span><span class="lr-go">' + esc(r[2]) + '</span></a>';
      }).join('');
      return '<div class="source-group"><h3>' + esc(group.title) + '</h3><div class="link-list">' + rows + '</div></div>';
    }).join('');
    $('#sources-grid').innerHTML = html;
  }

  /* ------------------------------------------------------------------ boot -- */
  function setupPwa() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('sw.js').catch(function () {});
      });
    }

    var installBtn = $('#install');
    if (!installBtn) return;
    var deferred = null;

    window.addEventListener('beforeinstallprompt', function (event) {
      event.preventDefault();
      deferred = event;
      installBtn.hidden = false;
    });

    installBtn.addEventListener('click', function () {
      if (!deferred) return;
      deferred.prompt();
      deferred.userChoice.then(function () {
        deferred = null;
        installBtn.hidden = true;
      });
    });

    window.addEventListener('appinstalled', function () {
      installBtn.hidden = true;
      deferred = null;
    });
  }

  function boot() {
    setupQuickChips();
    setupSearch();
    setupPwa();

    $('#refresh').addEventListener('click', function () {
      if (state.current) selectCity(state.current.name);
    });

    $('#toggle-raw').addEventListener('click', function () {
      var panel = $('#raw-panel');
      var pressed = this.getAttribute('aria-pressed') === 'true';
      this.setAttribute('aria-pressed', String(!pressed));
      panel.hidden = pressed;
      if (!pressed) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    $('#copy-raw').addEventListener('click', function () {
      var text = $('#raw-json').textContent;
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () {
        this.textContent = 'Copiado';
        var self = this;
        setTimeout(function () { self.textContent = 'Copiar'; }, 1600);
      }.bind(this));
    });

    var resize = debounce(function () { drawChart(); }, 140);
    window.addEventListener('resize', resize);

    loadCities().then(function () {
      var params = new URLSearchParams(window.location.search);
      var requested = params.get('city');
      if (requested) {
        var match = cityByName(requested);
        if (match) { selectCity(match.name); return; }
      }
      var hash = normalize(window.location.hash.replace('#', ''));
      if (hash) {
        var byHash = cityByName(hash);
        if (byHash) { selectCity(byHash.name); return; }
      }
    }).catch(function (error) {
      console.error('Falha ao carregar municípios:', error);
      $('#empty').hidden = false;
      var card = $('.empty-card p');
      if (card) card.innerHTML = 'Não foi possível carregar a base de municípios. Verifique a conexão e recarregue a página.';
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();





