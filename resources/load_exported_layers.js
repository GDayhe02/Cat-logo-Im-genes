(function() {
	// Create ol layers from exported json_* variables and apply style_* functions
	function detectDataProjection(jsonObj) {
		try {
			var name = (jsonObj.crs && jsonObj.crs.properties && jsonObj.crs.properties.name) || '';
			name = name.toString();
			if (name.indexOf('25830') !== -1) return 'EPSG:25830';
			if (name.indexOf('4326') !== -1) return 'EPSG:4326';
			if (name.toUpperCase().indexOf('CRS84') !== -1) return 'EPSG:4326';
		} catch (e) {}
		return 'EPSG:4326';
	}

	function addGeoJsonLayer(map, format, jsonVarName, styleFuncName, options) {
		options = options || {};
		var jsonObj = window[jsonVarName];
		if (!jsonObj) return null;
		var dataProj = detectDataProjection(jsonObj);
		var features = format.readFeatures(jsonObj, {
			dataProjection: dataProj,
			featureProjection: map.getView().getProjection()
		});
		var src = new ol.source.Vector({ features: features });
		var layer = new ol.layer.Vector({
			source: src,
			style: (window[styleFuncName] ? window[styleFuncName] : undefined)
		});
		// metadata for layer switcher / popups
		layer.set('title', options.title || jsonVarName);
		layer.set('interactive', options.interactive !== false);
		map.addLayer(layer);
		if (Array.isArray(window.layersList)) window.layersList.push(layer);
		if (Array.isArray(window.popupLayers)) window.popupLayers.push(typeof ALL_FIELDS !== 'undefined' ? ALL_FIELDS : 1);
		return layer;
	}

	function run() {
		if (typeof ol === 'undefined' || typeof map === 'undefined') {
			return;
		}
		var format = new ol.format.GeoJSON();
		// Add known exported layers (names come from qgis2web export)
		var lim = addGeoJsonLayer(map, format, 'json_LimiteTMChiva_2024_2', 'style_LimiteTMChiva_2024_2', { title: 'Límite TM Chiva' });
		var elem = addGeoJsonLayer(map, format, 'json_ElementosCatalogo_1', 'style_ElementosCatalogo_1', { title: 'Elementos Catálogo' });
		var rec = addGeoJsonLayer(map, format, 'json_RecursosPaisajisticos_0', 'style_RecursosPaisajisticos_0', { title: 'Recursos Paisajísticos' });

		// Fit view to the Límite TM Chiva if available, otherwise fit to combined extent of added layers
		try {
			var view = map.getView();
			var extent = null;
			if (lim) extent = lim.getSource().getExtent();
			if ((!extent || ol.extent.isEmpty(extent)) && elem) extent = elem.getSource().getExtent();
			if ((!extent || ol.extent.isEmpty(extent)) && rec) extent = rec.getSource().getExtent();
			if (extent && !ol.extent.isEmpty(extent)) {
				view.fit(extent, { padding: [50,50,50,50], maxZoom: 15 });
			}
		} catch (e) { console.warn('No se pudo ajustar la vista al límite:', e); }

		// expose for debugging
		window._exportedLayers = { lim: lim, elem: elem, rec: rec };
	}

	// run after load to ensure all json_* and style_* vars are defined
	try {
		if (document.readyState === 'complete') {
			run();
		} else {
			window.addEventListener('load', run);
		}
	} catch (e) { setTimeout(run, 300); }
})();
