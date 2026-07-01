(function() {
  const geojsonUrl = './data/FotosALL.geojson';
  const idsUrl = './data/fotos_ids.json';
  const popupContainer = document.getElementById('popup');
  const popupContent = document.getElementById('popup-content');
  const popupCloser = document.getElementById('popup-closer');

  const popupOverlay = new ol.Overlay({
    element: popupContainer,
    autoPan: true,
    autoPanAnimation: { duration: 250 }
  });
  map.addOverlay(popupOverlay);

  popupCloser.addEventListener('click', function() {
    popupOverlay.setPosition(undefined);
    popupCloser.blur();
    return false;
  });

  let fotoIdMap = {};
  const driveFolderUrl = 'https://drive.google.com/drive/folders/1j_xRyV1QDuI5VJqo9VBDN2adeIizR8lq';

  function formatPopup(feature) {
    const props = feature.getProperties();
    const name = props.Name || props.name || 'Sin nombre';
    const date = props.Date || '';
    const time = props.Time || '';
    const id = fotoIdMap[name];
    const fullUrl = id ? `https://drive.google.com/file/d/${id}/view?usp=drive_link` : null;

    if (!id) {
      console.warn('Foto sin ID en fotos_ids.json (coincidencia exacta requerida):', name);
    }

    return `
      <strong>${name}</strong>
      <div>${date} ${time}</div>
      ${id ? `<div><a target="_blank" rel="noopener noreferrer" href="${fullUrl}">Click para ver la imagen</a></div>` : `<div><em>ID no encontrado en fotos_ids.json</em></div><div><a target="_blank" rel="noopener noreferrer" href="${driveFolderUrl}">Abrir carpeta de fotos</a></div>`}
    `;
  }

  const BASE_RADIUS = 6;
  const HOVER_RADIUS = 12;
  const baseFill = '#b5e5ff';
  const hoverFill = '#0f4db8';

  let hoveredFeature = null;

  function makeStyle(radius, fillColor) {
    return new ol.style.Style({
      image: new ol.style.Circle({
        radius: radius,
        fill: new ol.style.Fill({ color: fillColor }),
        stroke: new ol.style.Stroke({ color: '#ffffff', width: 2 })
      })
    });
  }

  function getFeatureStyle(feature) {
    const anim = feature.get('__animRadius');
    const r = (typeof anim === 'number') ? anim : BASE_RADIUS;
    const color = feature === hoveredFeature ? hoverFill : baseFill;
    return makeStyle(r, color);
  }

  const source = new ol.source.Vector();
  const fotosLayer = new ol.layer.Vector({
    source: source,
    style: getFeatureStyle
  });
  map.addLayer(fotosLayer);

  // Simple per-feature animation helper: animate __animRadius property and trigger redraws
  function animateFeatureRadius(feature, from, to, duration) {
    if (!feature) return;
    if (feature.__animCancel) {
      feature.__animCancel();
    }
    const start = performance.now();
    let rafId = null;
    function step(now) {
      const t = Math.min(1, (now - start) / duration);
      const eased = t < 0.5 ? 2*t*t : -1 + (4 - 2*t)*t; // smooth ease
      const value = from + (to - from) * eased;
      feature.set('__animRadius', value);
      fotosLayer.changed();
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        feature.__animCancel = null;
      }
    }
    feature.__animCancel = function() { if (rafId) cancelAnimationFrame(rafId); feature.__animCancel = null; };
    rafId = requestAnimationFrame(step);
  }

  Promise.all([
    fetch(idsUrl).then(function(response) {
      return response.ok ? response.json() : {};
    }),
    fetch(geojsonUrl).then(function(response) {
      if (!response.ok) {
        throw new Error('No se pudo cargar ' + geojsonUrl);
      }
      return response.text();
    })
  ])
  .then(function(results) {
    fotoIdMap = results[0] || {};
    const geojsonText = results[1];

    const format = new ol.format.GeoJSON();
    const features = format.readFeatures(geojsonText, {
      dataProjection: 'EPSG:25830',
      featureProjection: map.getView().getProjection()
    });

    source.addFeatures(features);
    if (features.length) {
      map.getView().fit(source.getExtent(), { padding: [50, 50, 50, 50], maxZoom: 18 });
    }
    // initialize anim radius for all features
    features.forEach(function(f) { f.set('__animRadius', BASE_RADIUS); });
    // add legend entry for Fotos layer
    try {
      const entries = document.getElementById('legend-entries');
      if (entries) {
        const item = document.createElement('div');
        item.style.display = 'flex';
        item.style.alignItems = 'center';
        item.style.marginBottom = '6px';
        const sw = document.createElement('span');
        sw.style.width = '14px';
        sw.style.height = '14px';
        sw.style.borderRadius = '50%';
        sw.style.background = baseFill;
        sw.style.boxShadow = '0 0 0 2px #fff inset';
        sw.style.marginRight = '8px';
        item.appendChild(sw);
        const label = document.createElement('span');
        label.textContent = 'Fotos (clic para ver)';
        item.appendChild(label);
        entries.appendChild(item);
      }
    } catch (e) { /* ignore DOM errors during headless build */ }
    // add simple legend entries for common qgis2web layers if present
    try {
      const entries2 = document.getElementById('legend-entries');
      if (entries2) {
        const known = [
          { varName: 'json_LimiteTMChiva_2024_2', label: 'Límite TM Chiva', type: 'poly' },
          { varName: 'json_ElementosCatalogo_1', label: 'Elementos Catálogo', type: 'point' },
          { varName: 'json_RecursosPaisajisticos_0', label: 'Recursos Paisajísticos', type: 'point' }
        ];
        known.forEach(function(k) {
          if (window[k.varName]) {
            const it = document.createElement('div');
            it.style.display = 'flex';
            it.style.alignItems = 'center';
            it.style.marginBottom = '6px';
            const sw = document.createElement('span');
            sw.style.width = '18px';
            sw.style.height = (k.type === 'poly') ? '10px' : '14px';
            sw.style.borderRadius = (k.type === 'point') ? '50%' : '2px';
            sw.style.background = (k.type === 'poly') ? 'transparent' : '#b5e5ff';
            if (k.type === 'poly') {
              sw.style.border = '2px solid rgba(60,60,60,0.7)';
            } else {
              sw.style.boxShadow = '0 0 0 2px #fff inset';
            }
            sw.style.marginRight = '8px';
            it.appendChild(sw);
            const label = document.createElement('span');
            label.textContent = k.label;
            it.appendChild(label);
            entries2.appendChild(it);
          }
        });
      }
    } catch (e) { }
  })
  .catch(function(error) {
    console.error('Error cargando la capa de fotos:', error);
  });

  map.on('pointermove', function(evt) {
    const feature = map.forEachFeatureAtPixel(evt.pixel, function(feature, layer) {
      return layer === fotosLayer ? feature : null;
    });
    if (feature !== hoveredFeature) {
      // animate previously hovered feature back to base
      if (hoveredFeature) {
        const cur = hoveredFeature.get('__animRadius') || BASE_RADIUS;
        animateFeatureRadius(hoveredFeature, cur, BASE_RADIUS, 220);
      }
      // animate newly hovered feature to hover radius
      if (feature) {
        const cur2 = feature.get('__animRadius') || BASE_RADIUS;
        animateFeatureRadius(feature, cur2, HOVER_RADIUS, 220);
      }
      hoveredFeature = feature;
    }
    map.getTargetElement().style.cursor = feature ? 'pointer' : '';
  });

  map.on('singleclick', function(evt) {
    const feature = map.forEachFeatureAtPixel(evt.pixel, function(feature, layer) {
      return layer === fotosLayer ? feature : null;
    });
    if (feature) {
      popupContent.innerHTML = formatPopup(feature);
      popupOverlay.setPosition(evt.coordinate);
    } else {
      popupOverlay.setPosition(undefined);
    }
  });
})();
