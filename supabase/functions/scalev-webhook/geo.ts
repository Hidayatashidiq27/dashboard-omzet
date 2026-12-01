// Perkiraan koordinat dari kota / provinsi tujuan pengiriman (hanya untuk titik di globe).
const CITIES: Record<string, [number, number]> = {
  "jakarta": [-6.2, 106.85], "jakarta pusat": [-6.18, 106.83], "jakarta selatan": [-6.26, 106.81],
  "jakarta barat": [-6.17, 106.76], "jakarta timur": [-6.23, 106.9], "jakarta utara": [-6.14, 106.88],
  "bekasi": [-6.24, 107.0], "tangerang": [-6.18, 106.63], "tangerang selatan": [-6.29, 106.71],
  "depok": [-6.4, 106.82], "bogor": [-6.6, 106.8], "bandung": [-6.91, 107.61], "cimahi": [-6.87, 107.54],
  "bandung barat": [-6.84, 107.48], "karawang": [-6.3, 107.3], "purwakarta": [-6.55, 107.44],
  "sukabumi": [-6.92, 106.93], "cirebon": [-6.72, 108.56], "tasikmalaya": [-7.33, 108.22],
  "garut": [-7.21, 107.9], "cianjur": [-6.82, 107.14], "serang": [-6.12, 106.15], "cilegon": [-6.0, 106.05],
  "semarang": [-6.97, 110.42], "surakarta": [-7.57, 110.82], "solo": [-7.57, 110.82],
  "yogyakarta": [-7.8, 110.37], "sleman": [-7.72, 110.36], "bantul": [-7.89, 110.33],
  "kulon progo": [-7.83, 110.16], "gunungkidul": [-7.97, 110.6], "gunung kidul": [-7.97, 110.6],
  "magelang": [-7.48, 110.22], "purwokerto": [-7.42, 109.23], "banyumas": [-7.45, 109.15],
  "tegal": [-6.87, 109.14], "pekalongan": [-6.89, 109.68], "kudus": [-6.8, 110.84], "klaten": [-7.7, 110.6],
  "surabaya": [-7.25, 112.75], "sidoarjo": [-7.45, 112.72], "gresik": [-7.16, 112.65],
  "malang": [-7.98, 112.63], "kediri": [-7.82, 112.01], "madiun": [-7.63, 111.52], "jember": [-8.17, 113.7],
  "banyuwangi": [-8.22, 114.37], "mojokerto": [-7.47, 112.43], "pasuruan": [-7.65, 112.9],
  "denpasar": [-8.65, 115.22], "badung": [-8.58, 115.18], "gianyar": [-8.54, 115.33], "mataram": [-8.58, 116.1],
  "kupang": [-10.17, 123.6], "medan": [3.6, 98.67], "deli serdang": [3.42, 98.7], "binjai": [3.6, 98.49],
  "pematangsiantar": [2.96, 99.06], "banda aceh": [5.55, 95.32], "padang": [-0.95, 100.36],
  "bukittinggi": [-0.3, 100.37], "pekanbaru": [0.51, 101.45], "dumai": [1.67, 101.45], "batam": [1.13, 104.05],
  "tanjung pinang": [0.92, 104.45], "jambi": [-1.61, 103.61], "palembang": [-2.98, 104.75],
  "bengkulu": [-3.8, 102.27], "bandar lampung": [-5.43, 105.26], "pangkal pinang": [-2.13, 106.11],
  "pontianak": [-0.03, 109.33], "singkawang": [0.9, 108.98], "palangka raya": [-2.21, 113.92],
  "palangkaraya": [-2.21, 113.92], "banjarmasin": [-3.32, 114.59], "banjarbaru": [-3.44, 114.83],
  "balikpapan": [-1.25, 116.85], "samarinda": [-0.5, 117.15], "bontang": [0.13, 117.5], "tarakan": [3.3, 117.63],
  "makassar": [-5.15, 119.43], "gowa": [-5.31, 119.74], "parepare": [-4.01, 119.62], "palu": [-0.9, 119.87],
  "kendari": [-3.97, 122.51], "manado": [1.47, 124.84], "bitung": [1.44, 125.19], "gorontalo": [0.54, 123.06],
  "mamuju": [-2.68, 118.89], "ambon": [-3.7, 128.18], "ternate": [0.79, 127.38], "sorong": [-0.88, 131.26],
  "manokwari": [-0.86, 134.06], "jayapura": [-2.53, 140.7], "timika": [-4.55, 136.89], "merauke": [-8.49, 140.4],
};

const PROVINCES: Record<string, [number, number]> = {
  "aceh": [4.7, 96.75], "sumatera utara": [2.12, 99.55], "sumatera barat": [-0.74, 100.8], "riau": [0.29, 101.71],
  "kepulauan riau": [3.95, 108.14], "jambi": [-1.49, 102.44], "sumatera selatan": [-3.32, 103.91],
  "bangka belitung": [-2.74, 106.44], "kepulauan bangka belitung": [-2.74, 106.44], "bengkulu": [-3.79, 102.26],
  "lampung": [-4.56, 105.41], "dki jakarta": [-6.2, 106.85], "jakarta": [-6.2, 106.85], "banten": [-6.41, 106.06],
  "jawa barat": [-6.89, 107.64], "jawa tengah": [-7.15, 110.14], "di yogyakarta": [-7.8, 110.37],
  "daerah istimewa yogyakarta": [-7.8, 110.37], "yogyakarta": [-7.8, 110.37], "jawa timur": [-7.54, 112.24],
  "bali": [-8.41, 115.19], "nusa tenggara barat": [-8.65, 117.36], "nusa tenggara timur": [-8.66, 121.08],
  "kalimantan barat": [-0.28, 111.48], "kalimantan tengah": [-1.68, 113.38], "kalimantan selatan": [-3.09, 115.28],
  "kalimantan timur": [0.54, 116.42], "kalimantan utara": [3.07, 116.04], "sulawesi utara": [0.62, 123.98],
  "gorontalo": [0.7, 122.45], "sulawesi tengah": [-1.43, 121.45], "sulawesi barat": [-2.84, 119.23],
  "sulawesi selatan": [-3.67, 119.97], "sulawesi tenggara": [-4.14, 122.17], "maluku": [-3.24, 130.15],
  "maluku utara": [1.57, 127.81], "papua": [-4.27, 138.08], "papua barat": [-1.34, 133.17],
  "papua barat daya": [-1.0, 131.5], "papua tengah": [-3.9, 136.3], "papua pegunungan": [-4.1, 138.9],
  "papua selatan": [-7.5, 139.5],
};

const clean = (s?: string | null) =>
  (s || "").toLowerCase().replace(/^(kota administrasi|kota|kabupaten|kab\.?|provinsi)\s+/, "").replace(/\s+/g, " ").trim();

export function locate(city?: string | null, province?: string | null): { lat: number; lng: number } | null {
  const c = clean(city), p = clean(province);
  const hit = CITIES[c] || (c && Object.entries(CITIES).find(([k]) => c.includes(k))?.[1]);
  if (hit) return { lat: hit[0], lng: hit[1] };
  const pv = PROVINCES[p] || (p && Object.entries(PROVINCES).find(([k]) => p.includes(k))?.[1]);
  if (pv) return { lat: pv[0] + (Math.random() - 0.5) * 0.6, lng: pv[1] + (Math.random() - 0.5) * 0.6 };
  return null;
}
