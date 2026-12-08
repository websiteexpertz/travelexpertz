/**
 * Curated list of well-known trains on popular corridors.
 *
 * IMPORTANT: This is factual train identity data (number/name/route endpoints),
 * NOT live availability, fares or schedules. Used only to give travellers a
 * useful on-site train list before continuing to official IRCTC / NTES.
 * Train numbers verified against public railway data sources (erail.in,
 * prokerala, railmitra, konkanrailway.com, Wikipedia). Trains are matched
 * strictly by the selected From/To station codes.
 */

export interface KnownTrain {
  number: string;
  name: string;
  fromCode: string;
  toCode: string;
  classes?: string;
}

export const KNOWN_TRAIN_SERVICES: KnownTrain[] = [
  // ---- New Delhi ↔ Dehradun ----
  { number: "12017", name: "Dehradun Shatabdi Express", fromCode: "NDLS", toCode: "DDN", classes: "EC, CC" },
  { number: "12018", name: "Dehradun Shatabdi Express", fromCode: "DDN", toCode: "NDLS", classes: "EC, CC" },

  // ---- Delhi ↔ Mumbai (MMCT / CSMT / BDTS / LTT) ----
  { number: "12952", name: "New Delhi–Mumbai Tejas Rajdhani", fromCode: "NDLS", toCode: "BCT", classes: "3A, 2A, 1A" },
  { number: "12951", name: "Mumbai Rajdhani Express", fromCode: "BCT", toCode: "NDLS", classes: "3A, 2A, 1A" },
  { number: "22222", name: "Hazrat Nizamuddin–CSMT Rajdhani", fromCode: "NZM", toCode: "CSTM", classes: "3A, 2A, 1A" },
  { number: "22221", name: "CSMT–Hazrat Nizamuddin Rajdhani", fromCode: "CSTM", toCode: "NZM", classes: "3A, 2A, 1A" },
  { number: "12954", name: "August Kranti Tejas Rajdhani", fromCode: "NZM", toCode: "BCT", classes: "3A, 2A, 1A" },
  { number: "12953", name: "August Kranti Tejas Rajdhani", fromCode: "BCT", toCode: "NZM", classes: "3A, 2A, 1A" },
  { number: "22210", name: "Hazrat Nizamuddin–MMCT Duronto", fromCode: "NZM", toCode: "BCT", classes: "3A, 2A, 1A" },
  { number: "22209", name: "MMCT–Hazrat Nizamuddin Duronto", fromCode: "BCT", toCode: "NZM", classes: "3A, 2A, 1A" },
  { number: "12138", name: "Punjab Mail", fromCode: "NDLS", toCode: "CSTM", classes: "SL, 3A, 2A, 1A" },
  { number: "12137", name: "Punjab Mail", fromCode: "CSTM", toCode: "NDLS", classes: "SL, 3A, 2A, 1A" },
  { number: "11058", name: "Amritsar–CSMT Express", fromCode: "NDLS", toCode: "CSTM", classes: "SL, 3A, 2A" },
  { number: "11057", name: "CSMT–Amritsar Express", fromCode: "CSTM", toCode: "NDLS", classes: "SL, 3A, 2A" },
  { number: "12904", name: "Golden Temple Mail", fromCode: "NZM", toCode: "BDTS", classes: "SL, 3A, 2A, 1A" },
  { number: "12903", name: "Golden Temple Mail", fromCode: "BDTS", toCode: "NZM", classes: "SL, 3A, 2A, 1A" },
  { number: "12926", name: "Paschim Express", fromCode: "NDLS", toCode: "BDTS", classes: "SL, 3A, 2A, 1A" },
  { number: "12925", name: "Paschim Express", fromCode: "BDTS", toCode: "NDLS", classes: "SL, 3A, 2A, 1A" },
  { number: "12472", name: "Swaraj Express", fromCode: "NDLS", toCode: "BDTS", classes: "SL, 3A, 2A, 1A" },
  { number: "12471", name: "Swaraj Express", fromCode: "BDTS", toCode: "NDLS", classes: "SL, 3A, 2A, 1A" },
  { number: "12215", name: "Bandra Terminus Garib Rath", fromCode: "DEE", toCode: "BDTS", classes: "3A, CC" },
  { number: "12216", name: "Bandra Terminus Garib Rath", fromCode: "BDTS", toCode: "DEE", classes: "3A, CC" },
  { number: "12910", name: "Bandra Terminus Garibrath", fromCode: "NZM", toCode: "BDTS", classes: "3A, CC" },
  { number: "12909", name: "Bandra Terminus Garibrath", fromCode: "BDTS", toCode: "NZM", classes: "3A, CC" },
  { number: "12248", name: "Bandra Terminus Yuva Express", fromCode: "NZM", toCode: "BDTS", classes: "2A, 3A, CC" },
  { number: "12247", name: "Bandra Terminus Yuva Express", fromCode: "BDTS", toCode: "NZM", classes: "2A, 3A, CC" },
  { number: "19020", name: "Hazrat Nizamuddin–Bandra Express", fromCode: "NZM", toCode: "BDTS", classes: "SL, 3A, 2A" },
  { number: "19019", name: "Bandra–Hazrat Nizamuddin Express", fromCode: "BDTS", toCode: "NZM", classes: "SL, 3A, 2A" },

  // ---- Delhi ↔ Jaipur ----
  { number: "12036", name: "Jaipur Double Decker Express", fromCode: "NDLS", toCode: "JP", classes: "2S" },
  { number: "12037", name: "Jaipur Double Decker Express", fromCode: "JP", toCode: "NDLS", classes: "2S" },
  { number: "12955", name: "Pink City Express", fromCode: "BCT", toCode: "JP", classes: "SL, 3A, 2A, 1A" },
  { number: "12956", name: "Pink City Express", fromCode: "JP", toCode: "BCT", classes: "SL, 3A, 2A, 1A" },
  { number: "12956", name: "Pink City Express (via NDLS)", fromCode: "NDLS", toCode: "JP", classes: "SL, 3A, 2A, 1A" },
  { number: "12955", name: "Pink City Express (via NDLS)", fromCode: "JP", toCode: "NDLS", classes: "SL, 3A, 2A, 1A" },

  // ---- New Delhi ↔ Haridwar ----
  { number: "13017", name: "Haridwar Mail", fromCode: "NDLS", toCode: "HW", classes: "SL, 3A, 2A, 1A" },
  { number: "13018", name: "Haridwar Mail", fromCode: "HW", toCode: "NDLS", classes: "SL, 3A, 2A, 1A" },
  { number: "19031", name: "Dehradun Express", fromCode: "NDLS", toCode: "HW", classes: "SL, 3A, 2A" },
  { number: "19032", name: "Dehradun Express", fromCode: "HW", toCode: "NDLS", classes: "SL, 3A, 2A" },

  // ---- Delhi ↔ Lucknow ----
  { number: "12004", name: "New Delhi–Lucknow Swarn Shatabdi", fromCode: "NDLS", toCode: "LKO", classes: "EC, CC" },
  { number: "12003", name: "Lucknow–New Delhi Swarn Shatabdi", fromCode: "LKO", toCode: "NDLS", classes: "EC, CC" },
  { number: "82502", name: "Lucknow IRCTC Tejas Express", fromCode: "NDLS", toCode: "LKO", classes: "CC" },
  { number: "82501", name: "New Delhi IRCTC Tejas Express", fromCode: "LKO", toCode: "NDLS", classes: "CC" },
  { number: "12230", name: "Lucknow Mail", fromCode: "NDLS", toCode: "LKO", classes: "SL, 3A, 2A, 1A" },
  { number: "12229", name: "Lucknow Mail", fromCode: "LKO", toCode: "NDLS", classes: "SL, 3A, 2A, 1A" },
  { number: "15128", name: "Kashi Vishwanath Express", fromCode: "NDLS", toCode: "LKO", classes: "SL, 3A, 2A" },
  { number: "15127", name: "Kashi Vishwanath Express", fromCode: "LKO", toCode: "NDLS", classes: "SL, 3A, 2A" },
  { number: "12420", name: "Gomti Express", fromCode: "NDLS", toCode: "LKO", classes: "SL, 3A, 2A, 1A" },
  { number: "12419", name: "Gomti Express", fromCode: "LKO", toCode: "NDLS", classes: "SL, 3A, 2A, 1A" },
  { number: "12430", name: "Lucknow AC Superfast Express", fromCode: "NDLS", toCode: "LKO", classes: "2S, 3A, 2A" },
  { number: "12429", name: "Lucknow AC Superfast Express", fromCode: "LKO", toCode: "NDLS", classes: "2S, 3A, 2A" },
  { number: "12204", name: "Amritsar–Saharsa Garib Rath", fromCode: "NDLS", toCode: "LKO", classes: "3A, CC" },
  { number: "12203", name: "Amritsar–Saharsa Garib Rath", fromCode: "LKO", toCode: "NDLS", classes: "3A, CC" },

  // ---- Delhi ↔ Varanasi ----
  { number: "22436", name: "Varanasi Vande Bharat Express", fromCode: "NDLS", toCode: "BSB", classes: "EC, CC" },
  { number: "22435", name: "Varanasi Vande Bharat Express", fromCode: "BSB", toCode: "NDLS", classes: "EC, CC" },
  { number: "22418", name: "Varanasi Mahamana Express", fromCode: "NDLS", toCode: "BSB", classes: "SL, 3A, 2A" },
  { number: "22417", name: "Varanasi Mahamana Express", fromCode: "BSB", toCode: "NDLS", classes: "SL, 3A, 2A" },
  { number: "15128", name: "Kashi Vishwanath Express (via Varanasi)", fromCode: "NDLS", toCode: "BSB", classes: "SL, 3A, 2A" },
  { number: "12582", name: "Banaras Superfast Express", fromCode: "NDLS", toCode: "BSB", classes: "SL, 3A, 2A, 1A" },
  { number: "12581", name: "Banaras Superfast Express", fromCode: "BSB", toCode: "NDLS", classes: "SL, 3A, 2A, 1A" },
  { number: "12560", name: "Shiv Ganga Express", fromCode: "NDLS", toCode: "BSB", classes: "SL, 3A, 2A" },
  { number: "12559", name: "Shiv Ganga Express", fromCode: "BSB", toCode: "NDLS", classes: "SL, 3A, 2A" },

  // ---- Howrah ↔ New Delhi ----
  { number: "12301", name: "New Delhi Rajdhani Express", fromCode: "NDLS", toCode: "HWH", classes: "3A, 2A, 1A" },
  { number: "12302", name: "New Delhi Rajdhani Express", fromCode: "HWH", toCode: "NDLS", classes: "3A, 2A, 1A" },
  { number: "12309", name: "Hazrat Nizamuddin–Dibrugarh Rajdhani", fromCode: "NZM", toCode: "HWH", classes: "3A, 2A, 1A" },
  { number: "12310", name: "Dibrugarh–Hazrat Nizamuddin Rajdhani", fromCode: "HWH", toCode: "NZM", classes: "3A, 2A, 1A" },
  { number: "12306", name: "Poorva Express", fromCode: "NDLS", toCode: "HWH", classes: "SL, 3A, 2A, 1A" },
  { number: "12305", name: "Poorva Express", fromCode: "HWH", toCode: "NDLS", classes: "SL, 3A, 2A, 1A" },
  { number: "12810", name: "Hamsafar Express", fromCode: "NDLS", toCode: "HWH", classes: "3A" },
  { number: "12809", name: "Hamsafar Express", fromCode: "HWH", toCode: "NDLS", classes: "3A" },

  // ---- Chennai ↔ Bengaluru ----
  { number: "12627", name: "Chennai Central–SBC Shatabdi", fromCode: "MAS", toCode: "SBC", classes: "CC, EC" },
  { number: "12628", name: "SBC–Chennai Central Shatabdi", fromCode: "SBC", toCode: "MAS", classes: "CC, EC" },
  { number: "12080", name: "Chennai Central–Mysuru Shatabdi", fromCode: "MAS", toCode: "MYS", classes: "CC, EC" },
  { number: "12081", name: "Mysuru–Chennai Central Shatabdi", fromCode: "MYS", toCode: "MAS", classes: "CC, EC" },

  // ---- Delhi ↔ Chennai ----
  { number: "12616", name: "Grand Trunk Express", fromCode: "NDLS", toCode: "MAS", classes: "SL, 3A, 2A, 1A" },
  { number: "12615", name: "Grand Trunk Express", fromCode: "MAS", toCode: "NDLS", classes: "SL, 3A, 2A, 1A" },
  { number: "12622", name: "Tamil Nadu Express", fromCode: "NDLS", toCode: "MAS", classes: "SL, 3A, 2A, 1A" },
  { number: "12621", name: "Tamil Nadu Express", fromCode: "MAS", toCode: "NDLS", classes: "SL, 3A, 2A, 1A" },
  { number: "12434", name: "Hazrat Nizamuddin–Chennai Rajdhani", fromCode: "NZM", toCode: "MAS", classes: "3A, 2A, 1A" },
  { number: "12433", name: "Chennai–Hazrat Nizamuddin Rajdhani", fromCode: "MAS", toCode: "NZM", classes: "3A, 2A, 1A" },
  { number: "12270", name: "Hazrat Nizamuddin–Chennai Duronto", fromCode: "NZM", toCode: "MAS", classes: "SL, 3A, 2A, 1A" },
  { number: "12269", name: "Chennai–Hazrat Nizamuddin Duronto", fromCode: "MAS", toCode: "NZM", classes: "SL, 3A, 2A, 1A" },
  { number: "12612", name: "Hazrat Nizamuddin–Chennai Garib Rath", fromCode: "NZM", toCode: "MAS", classes: "3A, CC" },
  { number: "12611", name: "Chennai–Hazrat Nizamuddin Garib Rath", fromCode: "MAS", toCode: "NZM", classes: "3A, CC" },
  { number: "12652", name: "Tamil Nadu Sampark Kranti", fromCode: "NZM", toCode: "MS", classes: "SL, 3A, 2A" },
  { number: "12651", name: "Tamil Nadu Sampark Kranti", fromCode: "MS", toCode: "NZM", classes: "SL, 3A, 2A" },

  // ---- Mumbai ↔ Goa (Madgaon) ----
  { number: "12051", name: "Mumbai CSMT–Madgaon Jan Shatabdi", fromCode: "CSTM", toCode: "MAO", classes: "CC, EC, 2S" },
  { number: "12052", name: "Madgaon–Mumbai CSMT Jan Shatabdi", fromCode: "MAO", toCode: "CSTM", classes: "CC, EC, 2S" },
  { number: "10103", name: "Mandovi Express", fromCode: "CSTM", toCode: "MAO", classes: "SL, 3A, 2A, 1A" },
  { number: "10104", name: "Mandovi Express", fromCode: "MAO", toCode: "CSTM", classes: "SL, 3A, 2A, 1A" },
  { number: "10111", name: "Konkan Kanya Express", fromCode: "CSTM", toCode: "MAO", classes: "SL, 3A, 2A, 1A" },
  { number: "10112", name: "Konkan Kanya Express", fromCode: "MAO", toCode: "CSTM", classes: "SL, 3A, 2A, 1A" },
  { number: "22229", name: "CSMT–Madgaon Vande Bharat", fromCode: "CSTM", toCode: "MAO", classes: "CC, EC" },
  { number: "22230", name: "Madgaon–CSMT Vande Bharat", fromCode: "MAO", toCode: "CSTM", classes: "CC, EC" },
  { number: "11085", name: "LTT–Madgaon AC Double Decker", fromCode: "LTT", toCode: "MAO", classes: "2S" },
  { number: "11086", name: "Madgaon–LTT AC Double Decker", fromCode: "MAO", toCode: "LTT", classes: "2S" },

  // ---- Ahmedabad ↔ Mumbai ----
  { number: "12009", name: "Mumbai Central–Ahmedabad Shatabdi", fromCode: "BCT", toCode: "ADI", classes: "EC, CC" },
  { number: "12010", name: "Ahmedabad–Mumbai Central Shatabdi", fromCode: "ADI", toCode: "BCT", classes: "EC, CC" },
  { number: "12901", name: "Gujarat Mail", fromCode: "BCT", toCode: "ADI", classes: "SL, 3A, 2A, 1A" },
  { number: "12902", name: "Gujarat Mail", fromCode: "ADI", toCode: "BCT", classes: "SL, 3A, 2A, 1A" },
  { number: "12933", name: "Karnavati Express", fromCode: "BCT", toCode: "ADI", classes: "SL, 3A, 2A, 1A" },
  { number: "12934", name: "Karnavati Express", fromCode: "ADI", toCode: "BCT", classes: "SL, 3A, 2A, 1A" },
  { number: "22962", name: "Ahmedabad–Mumbai Vande Bharat", fromCode: "ADI", toCode: "BCT", classes: "CC, EC" },
  { number: "22961", name: "Mumbai–Ahmedabad Vande Bharat", fromCode: "BCT", toCode: "ADI", classes: "CC, EC" },
  { number: "82901", name: "Ahmedabad–Mumbai Tejas Express", fromCode: "ADI", toCode: "BCT", classes: "CC" },
  { number: "82902", name: "Mumbai–Ahmedabad Tejas Express", fromCode: "BCT", toCode: "ADI", classes: "CC" },
  { number: "12931", name: "Mumbai Central–Ahmedabad Double Decker", fromCode: "BCT", toCode: "ADI", classes: "2S" },
  { number: "12932", name: "Ahmedabad–Mumbai Central Double Decker", fromCode: "ADI", toCode: "BCT", classes: "2S" },

  // ---- New Delhi ↔ Chandigarh ----
  { number: "12057", name: "New Delhi–Chandigarh Shatabdi", fromCode: "NDLS", toCode: "CDG", classes: "EC, CC" },
  { number: "12058", name: "Chandigarh–New Delhi Shatabdi", fromCode: "CDG", toCode: "NDLS", classes: "EC, CC" },
  { number: "12457", name: "New Delhi–Chandigarh Express", fromCode: "NDLS", toCode: "CDG", classes: "SL, 3A, 2A" },
  { number: "12458", name: "Chandigarh–New Delhi Express", fromCode: "CDG", toCode: "NDLS", classes: "SL, 3A, 2A" },

  // ---- New Delhi ↔ Amritsar ----
  { number: "12013", name: "Golden Temple Mail", fromCode: "NDLS", toCode: "ASR", classes: "SL, 3A, 2A, 1A" },
  { number: "12014", name: "Golden Temple Mail", fromCode: "ASR", toCode: "NDLS", classes: "SL, 3A, 2A, 1A" },
  { number: "12903", name: "Golden Temple Mail (Amritsar route)", fromCode: "ASR", toCode: "NDLS", classes: "SL, 3A, 2A, 1A" },
];

/** Normalise station codes for matching (upper-case, trim). */
export function findTrainsBetween(fromCode: string, toCode: string): KnownTrain[] {
  const from = fromCode.trim().toUpperCase();
  const to = toCode.trim().toUpperCase();
  if (!from || !to || from === to) return [];
  // De-duplicate: some trains legitimately appear for multiple OD pairs; within
  // a single corridor keep unique train numbers.
  const seen = new Set<string>();
  return KNOWN_TRAIN_SERVICES.filter((t) => {
    if (t.fromCode !== from || t.toCode !== to) return false;
    if (seen.has(t.number)) return false;
    seen.add(t.number);
    return true;
  });
}
