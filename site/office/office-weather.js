// 虛擬辦公室：窗外天氣。瀏覽器直接向 Open-Meteo 查（免費、不用帳號與金鑰），每 30 分鐘一次。
// 預設台北；點窗戶左上角可換台灣各縣市，存在這台瀏覽器的 localStorage（office.city），可一鍵回台北。
// 只讀回溫度與天氣代碼兩個數字，讀不到就只顯示時間，不影響其他功能。
(function (root) {
  const KEY = 'office.city', EVERY = 30 * 60000;
  const CITIES = [
    ['台北', 25.0375, 121.5637], ['新北', 25.012, 121.4657], ['基隆', 25.1283, 121.7419], ['桃園', 24.9936, 121.301],
    ['新竹市', 24.8138, 120.9675], ['新竹縣', 24.8387, 121.0177], ['苗栗', 24.5602, 120.8214], ['台中', 24.1477, 120.6736],
    ['彰化', 24.0809, 120.5389], ['南投', 23.9097, 120.6838], ['雲林', 23.7092, 120.4313], ['嘉義市', 23.4801, 120.4491],
    ['嘉義縣', 23.4518, 120.2555], ['台南', 22.9999, 120.227], ['高雄', 22.6273, 120.3014], ['屏東', 22.6727, 120.488],
    ['宜蘭', 24.757, 121.7533], ['花蓮', 23.9871, 121.6015], ['台東', 22.7583, 121.1444], ['澎湖', 23.5711, 119.5793],
    ['金門', 24.4493, 118.3767], ['連江', 26.1505, 119.9499],
  ];
  const find = (name) => CITIES.find((c) => c[0] === name) || CITIES[0];
  function city() { let v = ''; try { v = localStorage.getItem(KEY) || ''; } catch (e) {} return find(v); }
  function setCity(name) { try { if (find(name)[0] === '台北') localStorage.removeItem(KEY); else localStorage.setItem(KEY, find(name)[0]); } catch (e) {} }

  let cache = null; // { city, at, temp, code }
  async function current(force) {
    const c = city();
    if (!force && cache && cache.city === c[0] && Date.now() - cache.at < EVERY) return cache;
    const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + c[1] + '&longitude=' + c[2] + '&current=temperature_2m,weather_code&timezone=Asia%2FTaipei';
    try {
      const r = await fetch(url, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
      const d = await r.json();
      const t = Number(d && d.current && d.current.temperature_2m), code = Number(d && d.current && d.current.weather_code);
      cache = { city: c[0], at: Date.now(), temp: Number.isFinite(t) ? Math.round(t) : null, code: Number.isFinite(code) ? code : null };
    } catch (e) {
      cache = { city: c[0], at: Date.now() - EVERY + 5 * 60000, temp: null, code: null }; // 失敗 5 分鐘後再試
    }
    return cache;
  }

  root.OfficeWeather = { CITIES, city, setCity, current, EVERY };
})(typeof window !== 'undefined' ? window : globalThis);
