/* =============================================================================
 * Clima RS — controlador de municípios (v1)
 * Agregador de APIs climáticas de acesso aberto · Rio Grande do Sul
 * Mantém getDataTo() para compatibilidade com a saída JSON.
 * ========================================================================== */
(function (global) {
  'use strict';

  var DATA_URL = 'https://raw.githubusercontent.com/api-clima-rs/api-clima-rs.github.io/refs/heads/main/api/repository/data/cities.json';

  var cache = { cities: null, index: null, promise: null };

  function normalize(value) {
    return String(value == null ? '' : value)
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }

  function fetchCities() {
    if (cache.cities) return Promise.resolve(cache.cities);
    if (cache.promise) return cache.promise;
    cache.promise = fetch(DATA_URL, { headers: { Accept: 'application/json' } })
      .then(function (response) {
        if (!response.ok) throw new Error('HTTP Error ' + response.status + ': Fetch data error');
        return response.json();
      })
      .then(function (json) {
        cache.cities = json;
        cache.index = new Map();
        json.forEach(function (entry) {
          if (!entry || typeof entry !== 'object') return;
          var name = Object.keys(entry)[0];
          var data = entry[name];
          if (data) cache.index.set(normalize(name), data);
        });
        cache.promise = null;
        return json;
      })
      .catch(function (error) {
        cache.promise = null;
        throw error;
      });
    return cache.promise;
  }

  function listCities() {
    return fetchCities().then(function (json) {
      return json.filter(function (entry) { return entry && typeof entry === 'object' && Object.keys(entry)[0]; })
        .map(function (entry) { return Object.keys(entry)[0]; })
        .sort(function (a, b) { return a.localeCompare(b, 'pt-BR'); });
    });
  }

  function getCity(name) {
    return fetchCities().then(function () {
      return cache.index.get(normalize(name)) || null;
    });
  }

  function getDataTo(cityName) {
    return getCity(cityName);
  }

  global.ClimaRS = {
    dataUrl: DATA_URL,
    fetchCities: fetchCities,
    listCities: listCities,
    getCity: getCity,
    getDataTo: getDataTo
  };

  global.getDataTo = getDataTo;
})(window);