/** Sentinel id for free-form latitude / longitude in the UI picker. */
export const CUSTOM_LOCATION_ID = "custom";

export type PanchangLocationPreset = {
  id: string;
  name: string;
  country: string;
  lat: number;
  lon: number;
};

export const COUNTRY_FLAGS: Record<string, string> = {
  Australia: "🇦🇺",
  Bangladesh: "🇧🇩",
  Brazil: "🇧🇷",
  Canada: "🇨🇦",
  China: "🇨🇳",
  Egypt: "🇪🇬",
  France: "🇫🇷",
  Germany: "🇩🇪",
  "Hong Kong": "🇭🇰",
  India: "🇮🇳",
  Indonesia: "🇮🇩",
  Italy: "🇮🇹",
  Japan: "🇯🇵",
  Kenya: "🇰🇪",
  Kuwait: "🇰🇼",
  Malaysia: "🇲🇾",
  Mauritius: "🇲🇺",
  Mexico: "🇲🇽",
  Nepal: "🇳🇵",
  Netherlands: "🇳🇱",
  "New Zealand": "🇳🇿",
  Nigeria: "🇳🇬",
  Oman: "🇴🇲",
  Pakistan: "🇵🇰",
  Philippines: "🇵🇭",
  Qatar: "🇶🇦",
  "Saudi Arabia": "🇸🇦",
  Singapore: "🇸🇬",
  "South Africa": "🇿🇦",
  "South Korea": "🇰🇷",
  Spain: "🇪🇸",
  "Sri Lanka": "🇱🇰",
  Switzerland: "🇨🇭",
  Thailand: "🇹🇭",
  "United Arab Emirates": "🇦🇪",
  "United Kingdom": "🇬🇧",
  "United States": "🇺🇸",
  Vietnam: "🇻🇳",
};

/** Compact degree string for select labels (e.g. 17°N, 81.78°E). */
export function formatLatLonLabel(lat: number, lon: number): string {
  const ns = lat >= 0 ? "N" : "S";
  const ew = lon >= 0 ? "E" : "W";
  const absLat = Math.abs(lat);
  const absLon = Math.abs(lon);
  const fmt = (n: number) =>
    Number.isInteger(n) ? String(n) : n.toFixed(4).replace(/\.?0+$/, "");
  return `${fmt(absLat)}°${ns}, ${fmt(absLon)}°${ew}`;
}

/** Full row text for native `<option>` (city + coordinates). */
export function formatPresetOptionLabel(p: PanchangLocationPreset): string {
  return `${p.name} — ${formatLatLonLabel(p.lat, p.lon)}`;
}

/**
 * Extensive preset places across India and major world countries.
 */
export const PANCHANG_LOCATION_PRESETS: PanchangLocationPreset[] = [
  // 🇦🇺 Australia
  { id: "sydney", name: "Sydney, NSW", country: "Australia", lat: -33.8688, lon: 151.2093 },
  { id: "melbourne", name: "Melbourne, VIC", country: "Australia", lat: -37.8136, lon: 144.9631 },
  { id: "brisbane", name: "Brisbane, QLD", country: "Australia", lat: -27.4705, lon: 153.0260 },
  { id: "perth", name: "Perth, WA", country: "Australia", lat: -31.9505, lon: 115.8605 },
  { id: "adelaide", name: "Adelaide, SA", country: "Australia", lat: -34.9285, lon: 138.6007 },
  { id: "canberra", name: "Canberra, ACT", country: "Australia", lat: -35.2809, lon: 149.1300 },
  { id: "goldcoast", name: "Gold Coast, QLD", country: "Australia", lat: -28.0167, lon: 153.4000 },

  // 🇧🇩 Bangladesh
  { id: "dhaka", name: "Dhaka", country: "Bangladesh", lat: 23.8103, lon: 90.4125 },
  { id: "chittagong", name: "Chittagong", country: "Bangladesh", lat: 22.3569, lon: 91.7832 },

  // 🇧🇷 Brazil
  { id: "saopaulo", name: "São Paulo", country: "Brazil", lat: -23.5505, lon: -46.6333 },
  { id: "riodejaneiro", name: "Rio de Janeiro", country: "Brazil", lat: -22.9068, lon: -43.1729 },
  { id: "brasilia", name: "Brasília", country: "Brazil", lat: -15.7975, lon: -47.8919 },

  // 🇨🇦 Canada
  { id: "toronto", name: "Toronto, ON", country: "Canada", lat: 43.6532, lon: -79.3832 },
  { id: "vancouver", name: "Vancouver, BC", country: "Canada", lat: 49.2827, lon: -123.1207 },
  { id: "montreal", name: "Montreal, QC", country: "Canada", lat: 45.5017, lon: -73.5673 },
  { id: "calgary", name: "Calgary, AB", country: "Canada", lat: 51.0447, lon: -114.0719 },
  { id: "ottawa", name: "Ottawa, ON", country: "Canada", lat: 45.4215, lon: -75.6972 },
  { id: "edmonton", name: "Edmonton, AB", country: "Canada", lat: 53.5461, lon: -113.4938 },

  // 🇨🇳 China
  { id: "beijing", name: "Beijing", country: "China", lat: 39.9042, lon: 116.4074 },
  { id: "shanghai", name: "Shanghai", country: "China", lat: 31.2304, lon: 121.4737 },
  { id: "guangzhou", name: "Guangzhou", country: "China", lat: 23.1291, lon: 113.2644 },
  { id: "shenzhen", name: "Shenzhen", country: "China", lat: 22.5431, lon: 114.0579 },

  // 🇪🇬 Egypt
  { id: "cairo", name: "Cairo", country: "Egypt", lat: 30.0444, lon: 31.2357 },

  // 🇫🇷 France
  { id: "paris", name: "Paris", country: "France", lat: 48.8566, lon: 2.3522 },
  { id: "lyon", name: "Lyon", country: "France", lat: 45.7640, lon: 4.8357 },

  // 🇩🇪 Germany
  { id: "frankfurt", name: "Frankfurt", country: "Germany", lat: 50.1109, lon: 8.6821 },
  { id: "berlin", name: "Berlin", country: "Germany", lat: 52.5200, lon: 13.4050 },
  { id: "munich", name: "Munich", country: "Germany", lat: 48.1351, lon: 11.5820 },
  { id: "hamburg", name: "Hamburg", country: "Germany", lat: 53.5511, lon: 9.9937 },

  // 🇭🇰 Hong Kong
  { id: "hongkong", name: "Hong Kong", country: "Hong Kong", lat: 22.3193, lon: 114.1694 },

  // 🇮🇳 INDIA - Andhra Pradesh
  { id: "rajahmundry", name: "Rajahmundry, AP", country: "India", lat: 17.0005, lon: 81.8040 },
  { id: "kakinada", name: "Kakinada, AP", country: "India", lat: 16.9891, lon: 82.2475 },
  { id: "visakhapatnam", name: "Visakhapatnam, AP", country: "India", lat: 17.6868, lon: 83.2185 },
  { id: "vijayawada", name: "Vijayawada, AP", country: "India", lat: 16.5062, lon: 80.6480 },
  { id: "guntur", name: "Guntur, AP", country: "India", lat: 16.3067, lon: 80.4365 },
  { id: "tirupati", name: "Tirupati, AP", country: "India", lat: 13.6288, lon: 79.4192 },
  { id: "nellore", name: "Nellore, AP", country: "India", lat: 14.4426, lon: 79.9865 },
  { id: "kurnool", name: "Kurnool, AP", country: "India", lat: 15.8281, lon: 78.0373 },
  { id: "anantapur", name: "Anantapur, AP", country: "India", lat: 14.6819, lon: 77.6006 },
  { id: "kadapa", name: "Kadapa, AP", country: "India", lat: 14.4673, lon: 78.8242 },
  { id: "eluru", name: "Eluru, AP", country: "India", lat: 16.7107, lon: 81.1035 },
  { id: "ongole", name: "Ongole, AP", country: "India", lat: 15.5057, lon: 80.0499 },
  { id: "vizianagaram", name: "Vizianagaram, AP", country: "India", lat: 18.1066, lon: 83.3956 },
  { id: "srikakulam", name: "Srikakulam, AP", country: "India", lat: 18.2949, lon: 83.8938 },
  { id: "machilipatnam", name: "Machilipatnam, AP", country: "India", lat: 16.1875, lon: 81.1389 },
  { id: "bhimavaram", name: "Bhimavaram, AP", country: "India", lat: 16.5449, lon: 81.5212 },
  { id: "tenali", name: "Tenali, AP", country: "India", lat: 16.2433, lon: 80.6400 },
  { id: "proddatur", name: "Proddatur, AP", country: "India", lat: 14.7508, lon: 78.5521 },
  { id: "nandyal", name: "Nandyal, AP", country: "India", lat: 15.4782, lon: 78.4836 },
  { id: "chittoor", name: "Chittoor, AP", country: "India", lat: 13.2172, lon: 79.1003 },
  { id: "hindupur", name: "Hindupur, AP", country: "India", lat: 13.8299, lon: 77.4941 },
  { id: "madanapalle", name: "Madanapalle, AP", country: "India", lat: 13.5521, lon: 78.5024 },
  { id: "tadepalligudem", name: "Tadepalligudem, AP", country: "India", lat: 16.8129, lon: 81.5273 },
  { id: "chirala", name: "Chirala, AP", country: "India", lat: 15.8246, lon: 80.3522 },

  // 🇮🇳 INDIA - Telangana
  { id: "hyderabad", name: "Hyderabad, Telangana", country: "India", lat: 17.3850, lon: 78.4867 },
  { id: "warangal", name: "Warangal, Telangana", country: "India", lat: 17.9689, lon: 79.5941 },
  { id: "karimnagar", name: "Karimnagar, Telangana", country: "India", lat: 18.4386, lon: 79.1288 },
  { id: "nizamabad", name: "Nizamabad, Telangana", country: "India", lat: 18.6725, lon: 78.0941 },
  { id: "khammam", name: "Khammam, Telangana", country: "India", lat: 17.2473, lon: 80.1514 },
  { id: "nalgonda", name: "Nalgonda, Telangana", country: "India", lat: 17.0577, lon: 79.2684 },
  { id: "mahbubnagar", name: "Mahbubnagar, Telangana", country: "India", lat: 16.7488, lon: 77.9856 },
  { id: "ramagundam", name: "Ramagundam, Telangana", country: "India", lat: 18.8000, lon: 79.4500 },
  { id: "suryapet", name: "Suryapet, Telangana", country: "India", lat: 17.1439, lon: 79.6239 },
  { id: "siddipet", name: "Siddipet, Telangana", country: "India", lat: 18.1018, lon: 78.8520 },
  { id: "miryalaguda", name: "Miryalaguda, Telangana", country: "India", lat: 16.8727, lon: 79.5630 },
  { id: "adilabad", name: "Adilabad, Telangana", country: "India", lat: 19.6641, lon: 78.5320 },

  // 🇮🇳 INDIA - Karnataka
  { id: "bengaluru", name: "Bengaluru, Karnataka", country: "India", lat: 12.9716, lon: 77.5946 },
  { id: "mysuru", name: "Mysuru, Karnataka", country: "India", lat: 12.2958, lon: 76.6394 },
  { id: "hubballi", name: "Hubballi-Dharwad, Karnataka", country: "India", lat: 15.3647, lon: 75.1240 },
  { id: "mangaluru", name: "Mangaluru, Karnataka", country: "India", lat: 12.9141, lon: 74.8560 },
  { id: "belagavi", name: "Belagavi, Karnataka", country: "India", lat: 15.8497, lon: 74.4977 },
  { id: "kalaburagi", name: "Kalaburagi, Karnataka", country: "India", lat: 17.3297, lon: 76.8343 },
  { id: "udupi", name: "Udupi, Karnataka", country: "India", lat: 13.3409, lon: 74.7421 },

  // 🇮🇳 INDIA - Tamil Nadu
  { id: "chennai", name: "Chennai, Tamil Nadu", country: "India", lat: 13.0827, lon: 80.2707 },
  { id: "coimbatore", name: "Coimbatore, Tamil Nadu", country: "India", lat: 11.0168, lon: 76.9558 },
  { id: "madurai", name: "Madurai, Tamil Nadu", country: "India", lat: 9.9252, lon: 78.1198 },
  { id: "tiruchirappalli", name: "Tiruchirappalli, Tamil Nadu", country: "India", lat: 10.7905, lon: 78.7047 },
  { id: "salem", name: "Salem, Tamil Nadu", country: "India", lat: 11.6643, lon: 78.1460 },
  { id: "tirunelveli", name: "Tirunelveli, Tamil Nadu", country: "India", lat: 8.7139, lon: 77.7567 },
  { id: "vellore", name: "Vellore, Tamil Nadu", country: "India", lat: 12.9165, lon: 79.1325 },
  { id: "kanchipuram", name: "Kanchipuram, Tamil Nadu", country: "India", lat: 12.8342, lon: 79.7036 },
  { id: "kanyakumari", name: "Kanyakumari, Tamil Nadu", country: "India", lat: 8.0883, lon: 77.5385 },

  // 🇮🇳 INDIA - Maharashtra
  { id: "mumbai", name: "Mumbai, Maharashtra", country: "India", lat: 19.0760, lon: 72.8777 },
  { id: "pune", name: "Pune, Maharashtra", country: "India", lat: 18.5204, lon: 73.8567 },
  { id: "nagpur", name: "Nagpur, Maharashtra", country: "India", lat: 21.1458, lon: 79.0882 },
  { id: "nashik", name: "Nashik, Maharashtra", country: "India", lat: 20.0059, lon: 73.7898 },
  { id: "aurangabad", name: "Chhatrapati Sambhajinagar (Aurangabad), MH", country: "India", lat: 19.8762, lon: 75.3433 },
  { id: "solapur", name: "Solapur, Maharashtra", country: "India", lat: 17.6599, lon: 75.9064 },
  { id: "kolhapur", name: "Kolhapur, Maharashtra", country: "India", lat: 16.7050, lon: 74.2433 },

  // 🇮🇳 INDIA - Gujarat
  { id: "ahmedabad", name: "Ahmedabad, Gujarat", country: "India", lat: 23.0225, lon: 72.5714 },
  { id: "surat", name: "Surat, Gujarat", country: "India", lat: 21.1702, lon: 72.8311 },
  { id: "vadodara", name: "Vadodara, Gujarat", country: "India", lat: 22.3072, lon: 73.1812 },
  { id: "rajkot", name: "Rajkot, Gujarat", country: "India", lat: 22.3039, lon: 70.8022 },

  // 🇮🇳 INDIA - Kerala
  { id: "kochi", name: "Kochi, Kerala", country: "India", lat: 9.9312, lon: 76.2673 },
  { id: "thiruvananthapuram", name: "Thiruvananthapuram, Kerala", country: "India", lat: 8.5241, lon: 76.9366 },
  { id: "kozhikode", name: "Kozhikode, Kerala", country: "India", lat: 11.2588, lon: 75.7804 },
  { id: "thrissur", name: "Thrissur, Kerala", country: "India", lat: 10.5276, lon: 76.2144 },

  // 🇮🇳 INDIA - North & East
  { id: "delhi", name: "New Delhi", country: "India", lat: 28.6139, lon: 77.2090 },
  { id: "kolkata", name: "Kolkata, West Bengal", country: "India", lat: 22.5726, lon: 88.3639 },
  { id: "lucknow", name: "Lucknow, Uttar Pradesh", country: "India", lat: 26.8467, lon: 80.9462 },
  { id: "kanpur", name: "Kanpur, Uttar Pradesh", country: "India", lat: 26.4499, lon: 80.3319 },
  { id: "varanasi", name: "Varanasi, Uttar Pradesh", country: "India", lat: 25.3176, lon: 82.9739 },
  { id: "ayodhya", name: "Ayodhya, Uttar Pradesh", country: "India", lat: 26.7922, lon: 82.1998 },
  { id: "prayagraj", name: "Prayagraj (Allahabad), UP", country: "India", lat: 25.4358, lon: 81.8463 },
  { id: "mathura", name: "Mathura, Uttar Pradesh", country: "India", lat: 27.4924, lon: 77.6737 },
  { id: "jaipur", name: "Jaipur, Rajasthan", country: "India", lat: 26.9124, lon: 75.7873 },
  { id: "jodhpur", name: "Jodhpur, Rajasthan", country: "India", lat: 26.2389, lon: 73.0243 },
  { id: "udaipur", name: "Udaipur, Rajasthan", country: "India", lat: 24.5854, lon: 73.7125 },
  { id: "patna", name: "Patna, Bihar", country: "India", lat: 25.5941, lon: 85.1376 },
  { id: "gaya", name: "Gaya, Bihar", country: "India", lat: 24.7914, lon: 85.0002 },
  { id: "bhubaneswar", name: "Bhubaneswar, Odisha", country: "India", lat: 20.2961, lon: 85.8245 },
  { id: "puri", name: "Puri, Odisha", country: "India", lat: 19.8135, lon: 85.8312 },
  { id: "ranchi", name: "Ranchi, Jharkhand", country: "India", lat: 23.3441, lon: 85.3096 },
  { id: "jamshedpur", name: "Jamshedpur, Jharkhand", country: "India", lat: 22.8046, lon: 86.2029 },
  { id: "bhopal", name: "Bhopal, Madhya Pradesh", country: "India", lat: 23.2599, lon: 77.4126 },
  { id: "indore", name: "Indore, Madhya Pradesh", country: "India", lat: 22.7196, lon: 75.8577 },
  { id: "ujjain", name: "Ujjain, Madhya Pradesh", country: "India", lat: 23.1765, lon: 75.7885 },
  { id: "raipur", name: "Raipur, Chhattisgarh", country: "India", lat: 21.2514, lon: 81.6296 },
  { id: "chandigarh", name: "Chandigarh, PB/HR", country: "India", lat: 30.7333, lon: 76.7794 },
  { id: "amritsar", name: "Amritsar, Punjab", country: "India", lat: 31.6340, lon: 74.8723 },
  { id: "ludhiana", name: "Ludhiana, Punjab", country: "India", lat: 30.9010, lon: 75.8573 },
  { id: "guwahati", name: "Guwahati, Assam", country: "India", lat: 26.1445, lon: 91.7362 },
  { id: "shrinagar", name: "Srinagar, J&K", country: "India", lat: 34.0837, lon: 74.7973 },
  { id: "dehradun", name: "Dehradun, Uttarakhand", country: "India", lat: 30.3165, lon: 78.0322 },
  { id: "haridwar", name: "Haridwar, Uttarakhand", country: "India", lat: 29.9457, lon: 78.1642 },
  { id: "shimla", name: "Shimla, Himachal Pradesh", country: "India", lat: 31.1048, lon: 77.1734 },
  { id: "central_source_tables", name: "Central India (MONRS station)", country: "India", lat: 23.18, lon: 82.5 },

  // 🇮🇩 Indonesia
  { id: "jakarta", name: "Jakarta", country: "Indonesia", lat: -6.2088, lon: 106.8456 },
  { id: "bali", name: "Denpasar (Bali)", country: "Indonesia", lat: -8.6705, lon: 115.2126 },

  // 🇮🇹 Italy
  { id: "rome", name: "Rome", country: "Italy", lat: 41.9028, lon: 12.4964 },
  { id: "milan", name: "Milan", country: "Italy", lat: 45.4642, lon: 9.1900 },

  // 🇯🇵 Japan
  { id: "tokyo", name: "Tokyo", country: "Japan", lat: 35.6762, lon: 139.6503 },
  { id: "osaka", name: "Osaka", country: "Japan", lat: 34.6937, lon: 135.5023 },

  // 🇰🇪 Kenya
  { id: "nairobi", name: "Nairobi", country: "Kenya", lat: -1.2921, lon: 36.8219 },

  // 🇰🇼 Kuwait
  { id: "kuwaitcity", name: "Kuwait City", country: "Kuwait", lat: 29.3759, lon: 47.9774 },

  // 🇲🇾 Malaysia
  { id: "kualalumpur", name: "Kuala Lumpur", country: "Malaysia", lat: 3.1390, lon: 101.6869 },
  { id: "penang", name: "George Town, Penang", country: "Malaysia", lat: 5.4164, lon: 100.3327 },

  // 🇲🇺 Mauritius
  { id: "portlouis", name: "Port Louis", country: "Mauritius", lat: -20.1609, lon: 57.5012 },

  // 🇲🇽 Mexico
  { id: "mexicocity", name: "Mexico City", country: "Mexico", lat: 19.4326, lon: -99.1332 },

  // 🇳🇵 Nepal
  { id: "kathmandu", name: "Kathmandu", country: "Nepal", lat: 27.7172, lon: 85.3240 },
  { id: "pokhara", name: "Pokhara", country: "Nepal", lat: 28.2096, lon: 83.9856 },

  // 🇳🇱 Netherlands
  { id: "amsterdam", name: "Amsterdam", country: "Netherlands", lat: 52.3676, lon: 4.9041 },

  // 🇳🇿 New Zealand
  { id: "auckland", name: "Auckland", country: "New Zealand", lat: -36.8485, lon: 174.7633 },
  { id: "wellington", name: "Wellington", country: "New Zealand", lat: -41.2865, lon: 174.7762 },

  // 🇳🇬 Nigeria
  { id: "lagos", name: "Lagos", country: "Nigeria", lat: 6.5244, lon: 3.3792 },

  // 🇴🇲 Oman
  { id: "muscat", name: "Muscat", country: "Oman", lat: 23.5880, lon: 58.3829 },

  // 🇵🇰 Pakistan
  { id: "karachi", name: "Karachi", country: "Pakistan", lat: 24.8607, lon: 67.0011 },
  { id: "lahore", name: "Lahore", country: "Pakistan", lat: 31.5204, lon: 74.3587 },

  // 🇵🇭 Philippines
  { id: "manila", name: "Manila", country: "Philippines", lat: 14.5995, lon: 120.9842 },

  // 🇶🇦 Qatar
  { id: "doha", name: "Doha", country: "Qatar", lat: 25.2854, lon: 51.5310 },

  // 🇸🇦 Saudi Arabia
  { id: "riyadh", name: "Riyadh", country: "Saudi Arabia", lat: 24.7136, lon: 46.6753 },
  { id: "jeddah", name: "Jeddah", country: "Saudi Arabia", lat: 21.5433, lon: 39.1728 },
  { id: "mecca", name: "Makkah (Mecca)", country: "Saudi Arabia", lat: 21.3891, lon: 39.8579 },
  { id: "medina", name: "Madinah (Medina)", country: "Saudi Arabia", lat: 24.5247, lon: 39.5692 },

  // 🇸🇬 Singapore
  { id: "singapore", name: "Singapore", country: "Singapore", lat: 1.3521, lon: 103.8198 },

  // 🇿🇦 South Africa
  { id: "johannesburg", name: "Johannesburg", country: "South Africa", lat: -26.2041, lon: 28.0473 },
  { id: "capetown", name: "Cape Town", country: "South Africa", lat: -33.9249, lon: 18.4241 },

  // 🇰🇷 South Korea
  { id: "seoul", name: "Seoul", country: "South Korea", lat: 37.5665, lon: 126.9780 },

  // 🇪🇸 Spain
  { id: "madrid", name: "Madrid", country: "Spain", lat: 40.4168, lon: -3.7038 },
  { id: "barcelona", name: "Barcelona", country: "Spain", lat: 41.3851, lon: 2.1734 },

  // 🇱🇰 Sri Lanka
  { id: "colombo", name: "Colombo", country: "Sri Lanka", lat: 6.9271, lon: 79.8612 },
  { id: "jaffna", name: "Jaffna", country: "Sri Lanka", lat: 9.6615, lon: 80.0255 },

  // 🇨🇭 Switzerland
  { id: "zurich", name: "Zurich", country: "Switzerland", lat: 47.3769, lon: 8.5417 },

  // 🇹🇭 Thailand
  { id: "bangkok", name: "Bangkok", country: "Thailand", lat: 13.7563, lon: 100.5018 },

  // 🇦🇪 United Arab Emirates
  { id: "dubai", name: "Dubai", country: "United Arab Emirates", lat: 25.2048, lon: 55.2708 },
  { id: "abudhabi", name: "Abu Dhabi", country: "United Arab Emirates", lat: 24.4539, lon: 54.3773 },
  { id: "sharjah", name: "Sharjah", country: "United Arab Emirates", lat: 25.3463, lon: 55.4209 },

  // 🇬🇧 United Kingdom
  { id: "london", name: "London", country: "United Kingdom", lat: 51.5074, lon: -0.1278 },
  { id: "manchester", name: "Manchester", country: "United Kingdom", lat: 53.4808, lon: -2.2426 },
  { id: "birmingham", name: "Birmingham", country: "United Kingdom", lat: 52.4862, lon: -1.8904 },
  { id: "edinburgh", name: "Edinburgh", country: "United Kingdom", lat: 55.9533, lon: -3.1883 },

  // 🇺🇸 United States
  { id: "newyork", name: "New York, NY", country: "United States", lat: 40.7128, lon: -74.0060 },
  { id: "losangeles", name: "Los Angeles, CA", country: "United States", lat: 34.0522, lon: -118.2437 },
  { id: "chicago", name: "Chicago, IL", country: "United States", lat: 41.8781, lon: -87.6298 },
  { id: "houston", name: "Houston, TX", country: "United States", lat: 29.7604, lon: -95.3698 },
  { id: "phoenix", name: "Phoenix, AZ", country: "United States", lat: 33.4484, lon: -112.0740 },
  { id: "sanjose", name: "San Jose / Bay Area, CA", country: "United States", lat: 37.3382, lon: -121.8863 },
  { id: "dallas", name: "Dallas / Fort Worth, TX", country: "United States", lat: 32.7767, lon: -96.7970 },
  { id: "atlanta", name: "Atlanta, GA", country: "United States", lat: 33.7490, lon: -84.3880 },
  { id: "seattle", name: "Seattle, WA", country: "United States", lat: 47.6062, lon: -122.3321 },
  { id: "washingtondc", name: "Washington D.C.", country: "United States", lat: 38.9072, lon: -77.0369 },
  { id: "boston", name: "Boston, MA", country: "United States", lat: 42.3601, lon: -71.0589 },
  { id: "miami", name: "Miami, FL", country: "United States", lat: 25.7617, lon: -80.1918 },

  // 🇻🇳 Vietnam
  { id: "hochiminh", name: "Ho Chi Minh City", country: "Vietnam", lat: 10.8231, lon: 106.6297 },
  { id: "hanoi", name: "Hanoi", country: "Vietnam", lat: 21.0285, lon: 105.8542 },
];

export function getSortedCountryNames(): string[] {
  const set = new Set<string>();
  PANCHANG_LOCATION_PRESETS.forEach((p) => set.add(p.country));
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

export function getPresetsGroupedByCountry(): Record<string, PanchangLocationPreset[]> {
  const groups: Record<string, PanchangLocationPreset[]> = {};
  const countries = getSortedCountryNames();
  countries.forEach((c) => {
    groups[c] = PANCHANG_LOCATION_PRESETS.filter((p) => p.country === c);
  });
  return groups;
}

export type ResolvedPanchangLocation = {
  lat: number;
  lon: number;
  location_name: string;
  tz_offset?: number;
};

/**
 * Resolve UI state to lat/lon + API label. Returns null if custom coordinates are invalid.
 */
export function resolvePanchangLocation(
  presetId: string,
  customLat: string,
  customLon: string,
  customName?: string,
): ResolvedPanchangLocation | null {
  if (presetId === CUSTOM_LOCATION_ID) {
    const lat = Number(customLat);
    const lon = Number(customLon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
    const name = customName?.trim() || `Detected Area (${formatLatLonLabel(lat, lon)})`;
    return { lat, lon, location_name: name };
  }
  const p = PANCHANG_LOCATION_PRESETS.find((x) => x.id === presetId) || PANCHANG_LOCATION_PRESETS[0];
  return { lat: p.lat, lon: p.lon, location_name: customName?.trim() || p.name };
}

export function findClosestPreset(lat: number, lon: number): { preset: PanchangLocationPreset; distanceDeg: number } {
  let closest = PANCHANG_LOCATION_PRESETS[0];
  let minD = Infinity;
  for (const p of PANCHANG_LOCATION_PRESETS) {
    const d = Math.hypot(p.lat - lat, p.lon - lon);
    if (d < minD) {
      minD = d;
      closest = p;
    }
  }
  return { preset: closest, distanceDeg: minD };
}

export async function reverseGeocodeLatLon(lat: number, lon: number): Promise<string | null> {
  try {
    const res = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`
    );
    if (res.ok) {
      const data = await res.json();
      const city = data.city || data.locality || data.town || data.village;
      const state = data.principalSubdivision || data.countryName;
      if (city && state) return `${city}, ${state}`;
      if (city) return city;
    }
  } catch {
    /* fallback */
  }

  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=10`
    );
    if (res.ok) {
      const data = await res.json();
      const addr = data.address || {};
      const place = addr.city || addr.town || addr.village || addr.county || addr.state_district;
      const state = addr.state;
      if (place && state) return `${place}, ${state}`;
      if (place) return place;
    }
  } catch {
    /* ignore */
  }

  return null;
}

export function dailyPanchangSearchParams(loc: ResolvedPanchangLocation): string {
  const q = new URLSearchParams();
  q.set("lat", String(loc.lat));
  q.set("lon", String(loc.lon));
  q.set("location_name", loc.location_name);
  if (loc.tz_offset != null) {
    q.set("tz_offset", String(loc.tz_offset));
  }
  return q.toString();
}
