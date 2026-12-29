// ============================================================================
// MASTER DATA TOKO FAMILYMART (610 STORES) & TOKO KEPEMILIKAN BESTIE (531 ASSIGNMENTS)
// Ported 1:1 from C:\FMCUVISITREPORT (master-stores-seed.js & bestie-in-charge-seed.js)
// ============================================================================

export interface MasterStore {
  code: string;
  name: string;
  type: string; // 'CVS' | 'FamiSuper' | 'Housing' | etc.
  city: string;
  region?: string;
  address: string;
  lat: number;
  lng: number;
  latitude?: number;
  longitude?: number;
  email: string;
  storePhone: string;
  storeHead: string;
  areaManager: string;
  areaManagerEmail: string;
  regionalManager: string;
  regionalManagerEmail: string;
}

export interface MasterStoreMetadata {
  version: number;          // monotonic ms or integer version
  updatedAt: string;        // ISO timestamp
  updatedBy: string;        // e.g. 'Admin FMCU'
  sourceFilename?: string;
  totalStores: number;
  addedCount: number;
  updatedCount: number;
  cloudSynced?: boolean;
}

export interface MasterStoreMergeResult {
  stores: MasterStore[];
  addedCount: number;
  updatedCount: number;
  unchangedCount: number;
  invalidCount: number;
  errors: string[];
}

export interface BestieStoreOwnership {
  bestieName: string;
  storeCode: string;
  storeName: string;
  originalStoreName?: string;
  address: string;
  areaManager: string;
  regionalManager: string;
}

export interface StoreWithOwnership extends MasterStore {
  isOwnedByBestie: boolean;
  ownerBestieName: string;
}

const STORAGE_KEY_MASTER_STORES = 'fmcu_master_stores_v1';
const STORAGE_KEY_MASTER_STORES_META = 'fmcu_master_stores_meta_v1';
const STORAGE_KEY_BESTIE_OWNERSHIP = 'fmcu_bestie_in_charge_v1';

const MASTER_STORES_IDB_NAME = 'fmcu_master_stores_db_v1';
const MASTER_STORES_IDB_VERSION = 1;
const MASTER_STORES_IDB_STORE = 'master_data';
const IDB_KEY_STORES = 'stores_list';
const IDB_KEY_META = 'stores_meta';
const IDB_KEY_BESTIE = 'bestie_ownership';

export const MASTER_STORES_BROADCAST_CHANNEL = 'fmcu_master_stores_sync';
export const MASTER_STORES_UPDATED_EVENT = 'fmcu:master-stores:updated';

export const BESTIE_IN_CHARGE_SHEET_CSV_URL =
  'https://docs.google.com/spreadsheets/d/1XAAfV0Pa6bU3CVH3umJBBSbNObOHorLcWl8UzLPtFp4/gviz/tq?tqx=out:csv&gid=1813325087';

export const INITIAL_MASTER_STORES: MasterStore[] = [
  {
    "code": "0001",
    "name": "CIBUBUR",
    "type": "FamiSuper",
    "city": "Depok",
    "address": "Jl. Alternatif Cibubur, Perumahan Raffles Hills,Cimangis Depok",
    "lat": -6.37632,
    "lng": 106.90414,
    "latitude": -6.37632,
    "longitude": 106.90414,
    "email": "store.fmcibubur@familymartindonesia.com",
    "storePhone": "08118894794",
    "storeHead": "Rio Pratama",
    "areaManager": "Satrio Handoyo",
    "areaManagerEmail": "satrio.handoyo@familymartindonesia.com",
    "regionalManager": "Sariyo, SS",
    "regionalManagerEmail": "sariyo@familymartindonesia.com"
  },
  {
    "code": "0002",
    "name": "BULUNGAN",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jalan Raya Bulungan No 18, Kebayoran Baru Jakarta Selatan Kelurahan Kramat Pela, Kecamatan Keb. Baru Jakarta Selatan ( Di depan GOR Bulungan)",
    "lat": -6.24276,
    "lng": 106.79613,
    "latitude": -6.24276,
    "longitude": 106.79613,
    "email": "store.bulungan@familymartindonesia.com",
    "storePhone": "081113309484",
    "storeHead": "Laela Desiani",
    "areaManager": "Poltak Boy Martins Ramayanto Siburian",
    "areaManagerEmail": "poltak.siburian@familymartindonesia.com",
    "regionalManager": "Muhammad Esa Mulya Nugraha",
    "regionalManagerEmail": "esa.nugraha@familymartindonesia.com"
  },
  {
    "code": "0003",
    "name": "PEJATEN",
    "type": "Housing",
    "city": "Jakarta Selatan",
    "address": "Jl. Pejaten Raya No.45A Pejaten Barat Jakarta Selatan Kel. Pejaten Barat, Kec. Pasar Minggu, Jakarta Selatan",
    "lat": -6.27897,
    "lng": 106.83958,
    "latitude": -6.27897,
    "longitude": 106.83958,
    "email": "store.pejaten@familymartindonesia.com",
    "storePhone": "08118894797",
    "storeHead": "Ridho Amril Syahfitrah",
    "areaManager": "Fatmi Munajatul Inayah",
    "areaManagerEmail": "fatmi.inayah@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0004",
    "name": "KELAPA GADING BOULEVARD",
    "type": "Housing",
    "city": "Jakarta Utara",
    "address": "Jln. Boulevard Barat Blok XC No.7 Kelapa gading, Jakarta Utara",
    "lat": -6.15674,
    "lng": 106.89833,
    "latitude": -6.15674,
    "longitude": 106.89833,
    "email": "store.fmgading@familymartindonesia.com",
    "storePhone": "081113409232",
    "storeHead": "Kamilah Fattin",
    "areaManager": "Abdul Wahed",
    "areaManagerEmail": "abdul.wahed@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0005",
    "name": "THAMRIN",
    "type": "Housing",
    "city": "Jakarta Pusat",
    "address": "Jl. Teluk Betung 1, Kebon Kacang, Tanah Abang, Jakarta Pusat, Apartemen Thamrin Residence, Ruko Blok Rtd Lg No. 17-18",
    "lat": -6.19723,
    "lng": 106.81725,
    "latitude": -6.19723,
    "longitude": 106.81725,
    "email": "store.fmthamrin@familymartindonesia.com",
    "storePhone": "08118894800",
    "storeHead": "Oktaviana Ayu Fajrin",
    "areaManager": "Lian Rush",
    "areaManagerEmail": "lian.rush@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0006",
    "name": "TANJUNG DUREN",
    "type": "CVS",
    "city": "Jakarta Barat",
    "address": "Jl. Tanjung Duren Raya No 1 ,Grogol Petamburan ,Jakarta Barat ,Dki 11510",
    "lat": -6.17397,
    "lng": 106.78815,
    "latitude": -6.17397,
    "longitude": 106.78815,
    "email": "store.fmtjduren@familymartindonesia.com",
    "storePhone": "08118894801",
    "storeHead": "Hardi Rafliansyah",
    "areaManager": "Muhammad Fadil",
    "areaManagerEmail": "muhammad.fadil@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0013",
    "name": "CIPETE",
    "type": "Housing",
    "city": "Jakarta Selatan",
    "address": "Jl. Cipete V No.1 Rt. 02 Rw.04 Kel. Cipete Selatan   Kec. Cilandak   Jakarta  Selatan",
    "lat": -6.27756,
    "lng": 106.80014,
    "latitude": -6.27756,
    "longitude": 106.80014,
    "email": "store.cipete@familymartindonesia.com",
    "storePhone": "08118894802",
    "storeHead": "Arifaldi Anwar",
    "areaManager": "Amir",
    "areaManagerEmail": "amir@familymartindonesia.com",
    "regionalManager": "Muhammad Esa Mulya Nugraha",
    "regionalManagerEmail": "esa.nugraha@familymartindonesia.com"
  },
  {
    "code": "0014",
    "name": "PTC",
    "type": "CVS",
    "city": "Jakarta Timur",
    "address": "Jl Bekasi Raya Rw 03 Km 21 ,Rawa Terate ,Cakung Jakarta Timur 13920",
    "lat": -6.18321,
    "lng": 106.91586,
    "latitude": -6.18321,
    "longitude": 106.91586,
    "email": "store.ptc@familymartindonesia.com",
    "storePhone": "08118894809",
    "storeHead": "Yovanda Fredian Istokri",
    "areaManager": "Arha Charisma Susila",
    "areaManagerEmail": "arha.susila@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0015",
    "name": "WOLTER MONGINSIDI",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Wolter Monginsidi No. 62 Rt.01 Rw.04 Kel. Pegogan Kec. Kebayoran Baru   Jakarta Selatan",
    "lat": -6.23904,
    "lng": 106.81151,
    "latitude": -6.23904,
    "longitude": 106.81151,
    "email": "store.woltermonginsidi@familymartindonesia.com",
    "storePhone": "081113305960",
    "storeHead": "Novia Andriani",
    "areaManager": "Poltak Boy Martins Ramayanto Siburian",
    "areaManagerEmail": "poltak.siburian@familymartindonesia.com",
    "regionalManager": "Muhammad Esa Mulya Nugraha",
    "regionalManagerEmail": "esa.nugraha@familymartindonesia.com"
  },
  {
    "code": "0019",
    "name": "KEMANG",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl.Kemang Raya No 31 Kel:Mampang Prapatan Kec. Bangka Raya",
    "lat": -6.26079,
    "lng": 106.81559,
    "latitude": -6.26079,
    "longitude": 106.81559,
    "email": "store.fmkemang@familymartindonesia.com",
    "storePhone": "08118894810",
    "storeHead": "Shiva Tri Aulia",
    "areaManager": "Amir",
    "areaManagerEmail": "amir@familymartindonesia.com",
    "regionalManager": "Muhammad Esa Mulya Nugraha",
    "regionalManagerEmail": "esa.nugraha@familymartindonesia.com"
  },
  {
    "code": "0028",
    "name": "MANGGA BESAR",
    "type": "CVS",
    "city": "Jakarta Barat",
    "address": "Jln. Mangga Besar Raya No.90 B Kel.Mangga Besar. Kec . Taman Sari 11180",
    "lat": -6.14877,
    "lng": 106.82645,
    "latitude": -6.14877,
    "longitude": 106.82645,
    "email": "store.fmmanggabesar@familymartindonesia.com",
    "storePhone": "08118894813",
    "storeHead": "Mohammad Rysa Fadillah",
    "areaManager": "Arha Charisma Susila",
    "areaManagerEmail": "arha.susila@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0030",
    "name": "PURI TELUK JAMBE 1 KARAWANG",
    "type": "Koperasi",
    "city": "Karawang",
    "address": "Perumahan Bumi Teluk Jambe, Blok I - 46 / 46 Teluk Jambe Timur , Karawang",
    "lat": -6.32874,
    "lng": 107.28139,
    "latitude": -6.32874,
    "longitude": 107.28139,
    "email": "store.fmtelukjambe@familymartindonesia.com",
    "storePhone": "081113309492",
    "storeHead": "Dewi Anjani Rengganis",
    "areaManager": "Nuryaman",
    "areaManagerEmail": "nuryaman@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0031",
    "name": "TOYOTA PLANT 3 KARAWANG",
    "type": "Koperasi",
    "city": "Karawang",
    "address": "Pt.Toyota Motor Manufacturing Indonesia (Tmmin) Plant 3 Jln.Transheksa Kiit Lot Kjie Toyota Desa Magakarya,Teluk Jambe Barat, Karawang Barat-Jawa Bara. Kode Pos 41361",
    "lat": -6.355417002918446,
    "lng": 107.26245510578028,
    "latitude": -6.355417002918446,
    "longitude": 107.26245510578028,
    "email": "store.toyomartplant3@familymartindonesia.com",
    "storePhone": "08118008420",
    "storeHead": "Nuryanto",
    "areaManager": "Nuryaman",
    "areaManagerEmail": "nuryaman@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0032",
    "name": "ATI KARAWANG",
    "type": "Koperasi",
    "city": "Karawang",
    "address": "Gedung Pt At Indonesia. Jl. Maligi Iii H1-5. 41361",
    "lat": -6.36553,
    "lng": 107.27031,
    "latitude": -6.36553,
    "longitude": 107.27031,
    "email": "store.fmati@familymartindonesia.com",
    "storePhone": "08118008421",
    "storeHead": "Wiwin Siti Latipah",
    "areaManager": "Nuryaman",
    "areaManagerEmail": "nuryaman@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0033",
    "name": "TOYOTA PLANT 1 SUNTER",
    "type": "Koperasi",
    "city": "Jakarta Utara",
    "address": "Jl. Laksda Yos Sudarso Sunter 1, RT.2/RW.9, Sunter Jaya, Tj. Priok, Kota Jakarta Utara, Daerah Khusus Ibukota Jakarta 14350",
    "lat": -6.15982,
    "lng": 106.8797,
    "latitude": -6.15982,
    "longitude": 106.8797,
    "email": "store.sunter1@familymartindonesia.com",
    "storePhone": "08118008422",
    "storeHead": "Aldhi Eko Saputra",
    "areaManager": "Nuryaman",
    "areaManagerEmail": "nuryaman@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0034",
    "name": "TOYOTA PLANT 1 KARAWANG",
    "type": "Koperasi",
    "city": "Karawang",
    "address": "Kawasan Industri Kiic Tol Jakarta Cikampek Km 47.Jl.Permata Raya Lot Dd-1, Karawang-Jawa Barat",
    "lat": -6.356438217353877,
    "lng": 107.29490695839712,
    "latitude": -6.356438217353877,
    "longitude": 107.29490695839712,
    "email": "store.toyomartplant1@familymartindonesia.com",
    "storePhone": "08118008423",
    "storeHead": "Nining Juitasari",
    "areaManager": "Nuryaman",
    "areaManagerEmail": "nuryaman@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0035",
    "name": "BIDAKARA 1 (GATOT SUBROTO)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Jalan Jendral Gatot Subroto Kav 53 , Pancoran , Jakarta Selatan 12870",
    "lat": -6.24173,
    "lng": 106.84136,
    "latitude": -6.24173,
    "longitude": 106.84136,
    "email": "store.fmbidakara1@familymartindonesia.com",
    "storePhone": "081113309483",
    "storeHead": "Reni Nuraini",
    "areaManager": "Mohhamad Sofyan",
    "areaManagerEmail": "mohhamad.sofyan@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0036",
    "name": "SUMMITMAS 2 (SUDIRMAN)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Kav. 61 - 62, Gedung Summitmas 2, Jl. Jend. Sudirman, Senayan, Kby. Baru, Kota Jakarta Selatan, Daerah Khusus Ibukota Jakarta 12190",
    "lat": -6.22624,
    "lng": 106.80429,
    "latitude": -6.22624,
    "longitude": 106.80429,
    "email": "store.fmsummitmas2@familymartindonesia.com",
    "storePhone": "08118894817",
    "storeHead": "Dita Aulia",
    "areaManager": "Ardianto Prayogo",
    "areaManagerEmail": "ardianto.prayogo@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0038",
    "name": "18TH RESIDENCE (KUNINGAN)",
    "type": "Housing",
    "city": "Jakarta Selatan",
    "address": "Jl. Taman Rasuna Tim., Rt.16/Rw.1, Menteng Atas, Kecamatan Setiabudi, Kota Jakarta Selatan, Daerah Khusus Ibukota Jakarta 12960",
    "lat": -6.21507,
    "lng": 106.83672,
    "latitude": -6.21507,
    "longitude": 106.83672,
    "email": "store.18residence@familymartindonesia.com",
    "storePhone": "08118894821",
    "storeHead": "Dayu Athayya Dzubyan",
    "areaManager": "Doni Ris Rinandar",
    "areaManagerEmail": "doni.rinandar@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0039",
    "name": "WISMA KEIAI (SUDIRMAN)",
    "type": "Office",
    "city": "Jakarta Pusat",
    "address": "Jl. Jend. Sudirman No.3-4,Karet Tengsin, Tanah Abang, Jakarta Pusat 10220",
    "lat": -6.20598,
    "lng": 106.82146,
    "latitude": -6.20598,
    "longitude": 106.82146,
    "email": "store.keiai@familymartindonesia.com",
    "storePhone": "08118894823",
    "storeHead": "Nita Junita",
    "areaManager": "Rosita",
    "areaManagerEmail": "rosita@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0040",
    "name": "SUDIRMAN PARK 1",
    "type": "FamiSuper",
    "city": "Jakarta Pusat",
    "address": "Jl. Kh. Mas Mansyur Kav. 35, Karet Tengsin, Tanah Abang, Kota Jakarta Pusat, Daerah Khusus Ibukota Jakarta 10220",
    "lat": -6.20567,
    "lng": 106.81786,
    "latitude": -6.20567,
    "longitude": 106.81786,
    "email": "store.fmsupark1@familymartindonesia.com",
    "storePhone": "08118894824",
    "storeHead": "Yemima Yuniarti",
    "areaManager": "Satrio Handoyo",
    "areaManagerEmail": "satrio.handoyo@familymartindonesia.com",
    "regionalManager": "Sariyo, SS",
    "regionalManagerEmail": "sariyo@familymartindonesia.com"
  },
  {
    "code": "0043",
    "name": "ASTON RASUNA (KUNINGAN)",
    "type": "FamiSuper",
    "city": "Jakarta Selatan",
    "address": "Aston Rasuna, Komplek Apartemen Taman Rasuna Tower 3/A, Jl. H. R. Rasuna Said, Setiabudi, Jakarta Pusat, Special Capital Region Of Jakarta 12960",
    "lat": -6.21921,
    "lng": 106.83635,
    "latitude": -6.21921,
    "longitude": 106.83635,
    "email": "store.astonrasuna@familymartindonesia.com",
    "storePhone": "08118894826",
    "storeHead": "Inez Syafitri Ramadhanti",
    "areaManager": "Satrio Handoyo",
    "areaManagerEmail": "satrio.handoyo@familymartindonesia.com",
    "regionalManager": "Sariyo, SS",
    "regionalManagerEmail": "sariyo@familymartindonesia.com"
  },
  {
    "code": "0044",
    "name": "GADING NIAS 1 (KELAPA GADING)",
    "type": "Housing",
    "city": "Jakarta Utara",
    "address": "Jl. Pegangsaan Ii No. 3, Kelapa Gading, Jakarta Utara 14250",
    "lat": -6.153707,
    "lng": 106.917365,
    "latitude": -6.153707,
    "longitude": 106.917365,
    "email": "store.fmalamanda@familymartindonesia.com",
    "storePhone": "08118894827",
    "storeHead": "Muhamad Irpan Maulana",
    "areaManager": "Rosita",
    "areaManagerEmail": "rosita@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0045",
    "name": "TAMAN RASUNA (KUNINGAN)",
    "type": "Housing",
    "city": "Jakarta Selatan",
    "address": "Jl. Taman Rasuna, Komplek Rasuna Epicentrum Tower 11 Lantai 4, Kuningan, Jakarta Selatan.",
    "lat": -6.2176,
    "lng": 106.83668,
    "latitude": -6.2176,
    "longitude": 106.83668,
    "email": "store.fmtamanrasuna@familymartindonesia.com",
    "storePhone": "08118894828",
    "storeHead": "Ihda Agitsni Kamila",
    "areaManager": "Doni Ris Rinandar",
    "areaManagerEmail": "doni.rinandar@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0046",
    "name": "CBD PLUIT APARTEMEN",
    "type": "Housing",
    "city": "Jakarta Utara",
    "address": "Jl. Pluit Selatan Raya No. 1 Penjaringan. Jakarta Utara",
    "lat": -6.127766,
    "lng": 106.789176,
    "latitude": -6.127766,
    "longitude": 106.789176,
    "email": "store.cbdpluit@familymartindonesia.com",
    "storePhone": "08118894829",
    "storeHead": "Eva Apriliana",
    "areaManager": "Kurnia Romadhoni",
    "areaManagerEmail": "kurnia.romadhoni@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0048",
    "name": "MENARA PRIMA (MEGA KUNINGAN)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Jl.Dr.Ide Anak Agung Gede Agung Blok G.2 (Jl.Lingkar Mega Kuningan)",
    "lat": -6.23037,
    "lng": 106.82618,
    "latitude": -6.23037,
    "longitude": 106.82618,
    "email": "store.fmprima@familymartindonesia.com",
    "storePhone": "08118894831",
    "storeHead": "Achmad Yuliansyah",
    "areaManager": "Mohhamad Sofyan",
    "areaManagerEmail": "mohhamad.sofyan@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0049",
    "name": "SEASON CITY APARTEMEN (LATUMEN",
    "type": "FamiSuper",
    "city": "Jakarta Barat",
    "address": "Jl. Jembatan Besi No.33 , Jembatan Besi Tambora-Jakarta Barat",
    "lat": -6.15337,
    "lng": 106.79591,
    "latitude": -6.15337,
    "longitude": 106.79591,
    "email": "store.seasoncity@familymartindonesia.com",
    "storePhone": "08118894832",
    "storeHead": "Lindah Lestari",
    "areaManager": "Satrio Handoyo",
    "areaManagerEmail": "satrio.handoyo@familymartindonesia.com",
    "regionalManager": "Sariyo, SS",
    "regionalManagerEmail": "sariyo@familymartindonesia.com"
  },
  {
    "code": "0050",
    "name": "PONDOK INDAH GOLF APARTEMEN",
    "type": "Housing",
    "city": "Jakarta Selatan",
    "address": "Jl. Metro Pondok Indah Blok Iii Bb, Pondok Indah, Jakarta Selatan, 12310",
    "lat": -6.27434,
    "lng": 106.78469,
    "latitude": -6.27434,
    "longitude": 106.78469,
    "email": "store.pdkindah@familymartindonesia.com",
    "storePhone": "08118894835",
    "storeHead": "Muhammad Alfian",
    "areaManager": "Amir Ashari",
    "areaManagerEmail": "amir.ashari@familymartindonesia.com",
    "regionalManager": "Muhammad Esa Mulya Nugraha",
    "regionalManagerEmail": "esa.nugraha@familymartindonesia.com"
  },
  {
    "code": "0051",
    "name": "TOYOTA HO SUNTER",
    "type": "Koperasi",
    "city": "Jakarta Utara",
    "address": "Jl. Yos Sudarso No.1 Sunter 14330 Jakarta Utara",
    "lat": -6.14129,
    "lng": 106.89047,
    "latitude": -6.14129,
    "longitude": 106.89047,
    "email": "store.fmsunterho@familymartindonesia.com",
    "storePhone": "08118008424",
    "storeHead": "Salsa Septiany",
    "areaManager": "Nuryaman",
    "areaManagerEmail": "nuryaman@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0053",
    "name": "BEJ TOWER (SUDIRMAN)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Jln. Jend. Sudirman Kav 52-53, Jakarta 12190  Indonesia",
    "lat": -6.22306,
    "lng": 106.80893,
    "latitude": -6.22306,
    "longitude": 106.80893,
    "email": "store.bej@familymartindonesia.com",
    "storePhone": "08118894837",
    "storeHead": "Genta Cahyo Saputra",
    "areaManager": "Ardianto Prayogo",
    "areaManagerEmail": "ardianto.prayogo@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0054",
    "name": "THE CAPITAL RESIDENCE (SCBD)",
    "type": "Housing",
    "city": "Jakarta Selatan",
    "address": "Jl Jenderal Sudirman Kav 52-53 Lot 24 Kawasan Niaga Sudirman Scbd",
    "lat": -6.22514,
    "lng": 106.81119,
    "latitude": -6.22514,
    "longitude": 106.81119,
    "email": "store.fmcapital@familymartindonesia.com",
    "storePhone": "08118894838",
    "storeHead": "Tri Wahyu",
    "areaManager": "Ardianto Prayogo",
    "areaManagerEmail": "ardianto.prayogo@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0055",
    "name": "TOYOTA PLANT 2 SUNTER",
    "type": "Koperasi",
    "city": "Jakarta Utara",
    "address": "Jl. Gaya Motor Ii Rt 09/09 Sungai Bambu",
    "lat": -6.13384,
    "lng": 106.88926,
    "latitude": -6.13384,
    "longitude": 106.88926,
    "email": "store.sunter2@familymartindonesia.com",
    "storePhone": "08118008425",
    "storeHead": "Andini Dwi Cahyani",
    "areaManager": "Nuryaman",
    "areaManagerEmail": "nuryaman@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0057",
    "name": "GRAHA NIAGA (SUDIRMAN)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Jalan Sudirman Kavling 58",
    "lat": -6.225122,
    "lng": 106.805818,
    "latitude": -6.225122,
    "longitude": 106.805818,
    "email": "store.fmgrahaniaga@familymartindonesia.com",
    "storePhone": "08118894839",
    "storeHead": "Destyana Aulia Pancasari",
    "areaManager": "Ardianto Prayogo",
    "areaManagerEmail": "ardianto.prayogo@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0058",
    "name": "WTC 2 (SUDIRMAN)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Jl.Jendral Sudirman Kav.29-31 , Jakarta Pusat 12920",
    "lat": -6.21559,
    "lng": 106.82116,
    "latitude": -6.21559,
    "longitude": 106.82116,
    "email": "store.wtc2@familymartindonesia.com",
    "storePhone": "08118894840",
    "storeHead": "Novita Yulianti",
    "areaManager": "Rosita",
    "areaManagerEmail": "rosita@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0059",
    "name": "TEMPO SCAN TOWER (KUNINGAN)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Jl. Hr. Rasuna Said Kav. 3-4, Jakarta 12950.",
    "lat": -6.23536,
    "lng": 106.82916,
    "latitude": -6.23536,
    "longitude": 106.82916,
    "email": "store.fmtemposcan@familymartindonesia.com",
    "storePhone": "08118894841",
    "storeHead": "Herdian Candra Thalita",
    "areaManager": "Mohhamad Sofyan",
    "areaManagerEmail": "mohhamad.sofyan@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0060",
    "name": "PATRA JASA (GATOT SUBROTO)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Jln. Gatot Subroto Kav 32-34  Jakarta 12950, Jakarta Selatan",
    "lat": -6.23371,
    "lng": 106.82353,
    "latitude": -6.23371,
    "longitude": 106.82353,
    "email": "store.patrajasa@familymartindonesia.com",
    "storePhone": "08118894842",
    "storeHead": "Deffano Dwinanda Hendriantoro",
    "areaManager": "Amir",
    "areaManagerEmail": "amir@familymartindonesia.com",
    "regionalManager": "Muhammad Esa Mulya Nugraha",
    "regionalManagerEmail": "esa.nugraha@familymartindonesia.com"
  },
  {
    "code": "0061",
    "name": "THE SUMMIT (KELAPA GADING)",
    "type": "CVS",
    "city": "Jakarta Utara",
    "address": "Jln.Boulevard Sentra Kelapa Gading Unit 9-10 Mkg 3,Jakarta Utara",
    "lat": -6.1576405200944215,
    "lng": 106.90909971761184,
    "latitude": -6.1576405200944215,
    "longitude": 106.90909971761184,
    "email": "store.fmthesummit@familymartindonesia.com",
    "storePhone": "08118894843",
    "storeHead": "Sukma Melati Widiastuti",
    "areaManager": "Abdul Wahed",
    "areaManagerEmail": "abdul.wahed@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0063",
    "name": "MENARA KARYA (KUNINGAN)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Jalan H.R Rasuna Said Blok X-5 Kav.1-2 Jakarta Selatan",
    "lat": -6.23269,
    "lng": 106.83083,
    "latitude": -6.23269,
    "longitude": 106.83083,
    "email": "store.fmmenarakarya@familymartindonesia.com",
    "storePhone": "08118894845",
    "storeHead": "Aprilia Nanda Sari",
    "areaManager": "Mohhamad Sofyan",
    "areaManagerEmail": "mohhamad.sofyan@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0064",
    "name": "MENTENG SQUARE APARTEMEN (SENE",
    "type": "Housing",
    "city": "Jakarta Timur",
    "address": "Jalan Matraman No.14 Senen Kota Jakarta Pusat Daerah Khusus Ibukota 10430",
    "lat": -6.20049,
    "lng": 106.85178,
    "latitude": -6.20049,
    "longitude": 106.85178,
    "email": "store.mentengsquare@familymartindonesia.com",
    "storePhone": "08118894846",
    "storeHead": "Tiara Diva Pratiwi",
    "areaManager": "Taufiq Qurohman",
    "areaManagerEmail": "taufiq.qurohman@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0065",
    "name": "MENARA BATAVIA (MAS MANSYUR)",
    "type": "Office",
    "city": "Jakarta Pusat",
    "address": "Kh.Mas Mansyur Kav.126",
    "lat": -6.21074,
    "lng": 106.81567,
    "latitude": -6.21074,
    "longitude": 106.81567,
    "email": "store.menarabatavia@familymartindonesia.com",
    "storePhone": "08118894847",
    "storeHead": "Rodiyah Sapitri",
    "areaManager": "Demas Ramanda",
    "areaManagerEmail": "demas.ramanda@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0066",
    "name": "AYANA MIDPLAZA (SUDIRMAN)",
    "type": "Hotel/ Rumah Sakit",
    "city": "Jakarta Pusat",
    "address": "Jalan Jendral Sudirman K 10-11 Hotel Intercontinental Mid Plaza",
    "lat": -6.20891,
    "lng": 106.81979,
    "latitude": -6.20891,
    "longitude": 106.81979,
    "email": "store.fmmidplaza@familymartindonesia.com",
    "storePhone": "08118894849",
    "storeHead": "Awanda Silvi Qurrota A'yun",
    "areaManager": "Rosita",
    "areaManagerEmail": "rosita@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0067",
    "name": "GRIYA NIAGA (BINTARO)",
    "type": "Office",
    "city": "Tangerang Selatan",
    "address": "Jl.Wahid Hasyim Blok B4 No.3Bintaro Jaya Sektor 7 Tangerang",
    "lat": -6.27353,
    "lng": 106.72382,
    "latitude": -6.27353,
    "longitude": 106.72382,
    "email": "store.fmgriyaniaga@familymartindonesia.com",
    "storePhone": "081113309500",
    "storeHead": "Dita Nur Azizah",
    "areaManager": "Alvi Naldi",
    "areaManagerEmail": "alvi.naldi@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0068",
    "name": "KIAT EKA SARI SERANG",
    "type": "Koperasi",
    "city": "Serang",
    "address": "Jl. Raya Serang Kragilan, 42184 Banten",
    "lat": -6.138087644368171,
    "lng": 106.28871719062506,
    "latitude": -6.138087644368171,
    "longitude": 106.28871719062506,
    "email": "store.fmkiatekasari@familymartindonesia.com",
    "storePhone": "08118008426",
    "storeHead": "Agus Saepul Ramadhan",
    "areaManager": "Hikmatullah",
    "areaManagerEmail": "hikmatullah@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0071",
    "name": "ATRIA (SUDIRMAN)",
    "type": "Office",
    "city": "Jakarta Pusat",
    "address": "Atria Sudirman, Jl Jend Sudirman Kav 3-4 Jakarta Selatan",
    "lat": -6.21361,
    "lng": 106.81745,
    "latitude": -6.21361,
    "longitude": 106.81745,
    "email": "store.atriasudirman@familymartindonesia.com",
    "storePhone": "08118894857",
    "storeHead": "Dwi Anggraeningrum",
    "areaManager": "Demas Ramanda",
    "areaManagerEmail": "demas.ramanda@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0074",
    "name": "BIDAKARA 2 (GATOT SUBROTO)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Jalan Jendral Gatot Subroto Kav 71-73 , Pancoran , Jakarta Selatan 12870",
    "lat": -6.24079,
    "lng": 106.84156,
    "latitude": -6.24079,
    "longitude": 106.84156,
    "email": "store.fmbidakara2@familymartindonesia.com",
    "storePhone": "08118894860",
    "storeHead": "Robby Syaefulloh Heryawan",
    "areaManager": "Mohhamad Sofyan",
    "areaManagerEmail": "mohhamad.sofyan@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0075",
    "name": "OASIS MITRA APARTEMEN",
    "type": "Housing",
    "city": "Jakarta Pusat",
    "address": "Jl. Senen Raya No. 135-137 Kel. Senen 10410 Kec. Senen Jakarta Pusat",
    "lat": -6.1751,
    "lng": 106.83976,
    "latitude": -6.1751,
    "longitude": 106.83976,
    "email": "store.fmoasis@familymartindonesia.com",
    "storePhone": "08118894861",
    "storeHead": "Anggun Tri Astina",
    "areaManager": "Tri Mulyadi",
    "areaManagerEmail": "tri.mulyadi@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0076",
    "name": "THE EAST (MEGA KUNINGAN)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Jl. Dr. Ide Anak Agung Gde Agung Kav E3.2 No.1 - Jakarta 12950",
    "lat": -6.2291,
    "lng": 106.82502,
    "latitude": -6.2291,
    "longitude": 106.82502,
    "email": "store.fmtheeast@familymartindonesia.com",
    "storePhone": "08118894862",
    "storeHead": "Affia Dwi Suciati",
    "areaManager": "Mohhamad Sofyan",
    "areaManagerEmail": "mohhamad.sofyan@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0077",
    "name": "MARGONDA 2 (DEPOK)",
    "type": "Housing",
    "city": "Depok",
    "address": "Margonda Raya, Apartemen Margonda Residence 1 Dan 2 (Seberang Rm Mang Kabayan), Depok, Indonesia, 16424",
    "lat": -6.36406,
    "lng": 106.83465,
    "latitude": -6.36406,
    "longitude": 106.83465,
    "email": "store.fmmargonda@familymartindonesia.com",
    "storePhone": "08118894865",
    "storeHead": "Ade Saputra",
    "areaManager": "Mochamad Ahmadi",
    "areaManagerEmail": "mochamad.ahmadi@familymartindonesia.com",
    "regionalManager": "Ceacillia Rica Ekawati",
    "regionalManagerEmail": "cecillia.ekawati@familymartindonesia.com"
  },
  {
    "code": "0078",
    "name": "PURI BINTARO",
    "type": "FamiSuper",
    "city": "Tangerang Selatan",
    "address": "Bintaro Jaya Sektor 9 Tangerang Jl.Maleo Raya Je No.5 / 30",
    "lat": -6.28645,
    "lng": 106.71413,
    "latitude": -6.28645,
    "longitude": 106.71413,
    "email": "store.fmpuribintaro@familymartindonesia.com",
    "storePhone": "081113409235",
    "storeHead": "Siti Aminah",
    "areaManager": "Satrio Handoyo",
    "areaManagerEmail": "satrio.handoyo@familymartindonesia.com",
    "regionalManager": "Sariyo, SS",
    "regionalManagerEmail": "sariyo@familymartindonesia.com"
  },
  {
    "code": "0079",
    "name": "SEMANGGI APARTEMEN",
    "type": "Housing",
    "city": "Jakarta Pusat",
    "address": "Jl. Jend. Gatot Subroto Kav. 53 B, Daerah Khusus Ibukota Jakarta 12190",
    "lat": -6.20229,
    "lng": 106.80168,
    "latitude": -6.20229,
    "longitude": 106.80168,
    "email": "store.fmaptsemanggi@familymartindonesia.com",
    "storePhone": "08118894873",
    "storeHead": "Meiksy Umbara",
    "areaManager": "Abdul Khair",
    "areaManagerEmail": "abdul.khair@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0080",
    "name": "MENARA KEBUN JERUK APARTEMEN",
    "type": "Housing",
    "city": "Jakarta Barat",
    "address": "Jl Arjuna Utara No 16 Rt 01/002 Kec Kebon Jeruk, Jakarta Barat 11510",
    "lat": -6.18657,
    "lng": 106.77783,
    "latitude": -6.18657,
    "longitude": 106.77783,
    "email": "store.fmkebunjeruk@familymartindonesia.com",
    "storePhone": "08118894876",
    "storeHead": "Dina Fourensa",
    "areaManager": "Muhammad Fadil",
    "areaManagerEmail": "muhammad.fadil@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0082",
    "name": "TALAVERA OFFICE PARK (SIMATUPA",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Jl. Tb Simatupang Kav 22-26 Cilandak Jakarta Selatan",
    "lat": -6.29129,
    "lng": 106.80364,
    "latitude": -6.29129,
    "longitude": 106.80364,
    "email": "store.talavera@familymartindonesia.com",
    "storePhone": "081119102216",
    "storeHead": "Nisa Ayu Faradila",
    "areaManager": "Amir Ashari",
    "areaManagerEmail": "amir.ashari@familymartindonesia.com",
    "regionalManager": "Muhammad Esa Mulya Nugraha",
    "regionalManagerEmail": "esa.nugraha@familymartindonesia.com"
  },
  {
    "code": "0083",
    "name": "WISMA MULIA (GATOT SUBROTO)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Jl. Jend. Gatot Subroto No.42, Kuningan Bar., Mampang Prpt., Kota Jakarta Selatan, Daerah Khusus Ibukota Jakarta 12710",
    "lat": -6.23509,
    "lng": 106.82351,
    "latitude": -6.23509,
    "longitude": 106.82351,
    "email": "store.fmwismamulia@familymartindonesia.com",
    "storePhone": "08118894879",
    "storeHead": "Putri Oktaviana",
    "areaManager": "Amir",
    "areaManagerEmail": "amir@familymartindonesia.com",
    "regionalManager": "Muhammad Esa Mulya Nugraha",
    "regionalManagerEmail": "esa.nugraha@familymartindonesia.com"
  },
  {
    "code": "0084",
    "name": "HOTEL FORMULE 1 CIKINI",
    "type": "Hotel/ Rumah Sakit",
    "city": "Jakarta Pusat",
    "address": "Jl.Cikini Raya No.75 , Jak-Pus",
    "lat": -6.19120154170888,
    "lng": 106.83872610674666,
    "latitude": -6.19120154170888,
    "longitude": 106.83872610674666,
    "email": "store.fmformulecikini@familymartindonesia.com",
    "storePhone": "08118894881",
    "storeHead": "Rizky Fadillah",
    "areaManager": "Rahmat Nopriansyah",
    "areaManagerEmail": "rahmat.nopriansyah@familymartindonesia.com",
    "regionalManager": "Ceacillia Rica Ekawati",
    "regionalManagerEmail": "cecillia.ekawati@familymartindonesia.com"
  },
  {
    "code": "0085",
    "name": "WISMA BNI 46 (SUDIRMAN)",
    "type": "Office",
    "city": "Jakarta Pusat",
    "address": "Jl. Jend. Sudirman Kav. 01, Jakarta Pusat 10220",
    "lat": -6.20392,
    "lng": 106.82041,
    "latitude": -6.20392,
    "longitude": 106.82041,
    "email": "store.bni46@familymartindonesia.com",
    "storePhone": "08118894882",
    "storeHead": "Nuraini Dwi Putri Meylinda",
    "areaManager": "Rosita",
    "areaManagerEmail": "rosita@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0086",
    "name": "INDONESIA CHEMICON JABABEKA",
    "type": "Koperasi",
    "city": "Bekasi",
    "address": "Kawasan Ejip-East Jakarta Industrial Park,Plot 4C,Cikarang Selatan,Bekasi,Jawa Barat 17550",
    "lat": -6.32851,
    "lng": 107.1185,
    "latitude": -6.32851,
    "longitude": 107.1185,
    "email": "store.fmchemicon@familymartindonesia.com",
    "storePhone": "08118008427",
    "storeHead": "Gilang Ramadhan",
    "areaManager": "Rani Citra Dewi",
    "areaManagerEmail": "rani.dewi@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0091",
    "name": "PAKUBUWONO VIEW APARTEMEN",
    "type": "Housing",
    "city": "Jakarta Selatan",
    "address": "Jl. Sultan Iskandar Muda No. 12, Kebayoran Lama, Jl. Nasional 12, Jakarta Selatan, Dki Jakarta, 12240",
    "lat": -6.23665,
    "lng": 106.78464,
    "latitude": -6.23665,
    "longitude": 106.78464,
    "email": "store.pakubuwono@familymartindonesia.com",
    "storePhone": "08118894885",
    "storeHead": "Desmawati",
    "areaManager": "Ima Nur Aisyah",
    "areaManagerEmail": "ima.aisyah@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0093",
    "name": "TELKOM LANDMARK (GATOT SUBROTO",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Telkom Landmark Tower Lt. 8 Unit R 5-6 Jl. Jenderal Gatot Subroto Kav.52 JAkarta 12710",
    "lat": -6.23032,
    "lng": 106.81802,
    "latitude": -6.23032,
    "longitude": 106.81802,
    "email": "store.telkomlandmark@familymartindonesia.com",
    "storePhone": "081197008335",
    "storeHead": "Umar Baihaqi",
    "areaManager": "Amir",
    "areaManagerEmail": "amir@familymartindonesia.com",
    "regionalManager": "Muhammad Esa Mulya Nugraha",
    "regionalManagerEmail": "esa.nugraha@familymartindonesia.com"
  },
  {
    "code": "0094",
    "name": "CHANDRA ASRI CILEGON",
    "type": "Koperasi",
    "city": "Cilegon",
    "address": "PT. Chandra Asri Petrochemical, JL Brigadir Jendral katamso No.40",
    "lat": -6.03459,
    "lng": 105.93721,
    "latitude": -6.03459,
    "longitude": 105.93721,
    "email": "store.chandraasri@familymartindonesia.com",
    "storePhone": "081113309496",
    "storeHead": "Rendi Febrian",
    "areaManager": "Hikmatullah",
    "areaManagerEmail": "hikmatullah@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0096",
    "name": "ADM HO SUNTER",
    "type": "Koperasi",
    "city": "Jakarta Utara",
    "address": "Jl. Gaya Motor III No. 5 Sunter II Jakarta Utara 14330",
    "lat": -6.13954,
    "lng": 106.88427,
    "latitude": -6.13954,
    "longitude": 106.88427,
    "email": "store.daihatsuho@familymartindonesia.com",
    "storePhone": "08118008436",
    "storeHead": "Daffa Pristian Saputra",
    "areaManager": "Rahmat Widodo",
    "areaManagerEmail": "rahmat.widodo@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0097",
    "name": "ADM CASTING PLANT 3 KARAWANG",
    "type": "Koperasi",
    "city": "Karawang",
    "address": "Jl. Maligi Raya Lot.A5, Karawang Industri KIIC, Jl. Tol Jakarta Cikampek KM47, Karawang Barat 41361, Jawa Barat",
    "lat": -6.353239062722379,
    "lng": 107.2743137580935,
    "latitude": -6.353239062722379,
    "longitude": 107.2743137580935,
    "email": "store.daihatsuplant3@familymartindonesia.com",
    "storePhone": "08118008438",
    "storeHead": "Dwi Rizki Handayani",
    "areaManager": "Rahmat Widodo",
    "areaManagerEmail": "rahmat.widodo@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0098",
    "name": "ADM STAMPING PLANT 1 SUNTER",
    "type": "Koperasi",
    "city": "Jakarta Utara",
    "address": "Jl. Gaya Motor II  Sunter II No.2 Jakarta Utara 14330",
    "lat": -6.134547110029447,
    "lng": 106.88327853110505,
    "latitude": -6.134547110029447,
    "longitude": 106.88327853110505,
    "email": "store.daihatsuplant1@familymartindonesia.com",
    "storePhone": "08118008441",
    "storeHead": "Gallih Rakha Putrasiwi",
    "areaManager": "Rahmat Widodo",
    "areaManagerEmail": "rahmat.widodo@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0099",
    "name": "ADM ENGINE PLANT 2 KARAWANG",
    "type": "Koperasi",
    "city": "Karawang",
    "address": "Jl. Maligi VI-M16, Kawasan Industri KIIC, Jl. Tol Jakarta, Cikampek KM47, Karawang Barat 41361, Jawa Barat",
    "lat": -6.370221747921461,
    "lng": 107.27541084460039,
    "latitude": -6.370221747921461,
    "longitude": 107.27541084460039,
    "email": "store.daihatsuplant2@familymartindonesia.com",
    "storePhone": "08118008442",
    "storeHead": "Yunita Mei Indahsari",
    "areaManager": "Rahmat Widodo",
    "areaManagerEmail": "rahmat.widodo@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0100",
    "name": "ADM ASSEMBLY PLANT 4 SUNTER",
    "type": "Koperasi",
    "city": "Jakarta Utara",
    "address": "Jl. Gaya Motor Barat No.3 Sunter II Jakarta Utara 14330",
    "lat": -6.131209306992071,
    "lng": 106.88261929092445,
    "latitude": -6.131209306992071,
    "longitude": 106.88261929092445,
    "email": "store.daihatsuplant4@familymartindonesia.com",
    "storePhone": "08118008443",
    "storeHead": "Prama Danode",
    "areaManager": "Rahmat Widodo",
    "areaManagerEmail": "rahmat.widodo@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0101",
    "name": "ADM ASSEMBLY PLANT 5 KARAWANG",
    "type": "Koperasi",
    "city": "Karawang",
    "address": "Kawasan Industri Suryacipta Karawang, Jl. Surya Pratama Blok I Kav.50 AB, Karawang Timur 41361, Jawa Barat",
    "lat": -6.416938192048316,
    "lng": 107.33632148877852,
    "latitude": -6.416938192048316,
    "longitude": 107.33632148877852,
    "email": "store.daihatsuplant5@familymartindonesia.com",
    "storePhone": "08118008445",
    "storeHead": "Nurul Faojiah",
    "areaManager": "Rahmat Widodo",
    "areaManagerEmail": "rahmat.widodo@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0102",
    "name": "STANDARD CHARTERED (SATRIO)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Jl. Prof.Dr Satrio No 164 karet Semanggi Jakarta Selatan 12930",
    "lat": -6.21783,
    "lng": 106.8187,
    "latitude": -6.21783,
    "longitude": 106.8187,
    "email": "store.standarchartered@familymartindonesia.com",
    "storePhone": "08118894890",
    "storeHead": "Muhamad Mahdi Ilhami",
    "areaManager": "Ahid",
    "areaManagerEmail": "ahid@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0103",
    "name": "LTC GLODOK",
    "type": "CVS",
    "city": "Jakarta Barat",
    "address": "Jl. Hayam Wuruk No. 127, Jakarta GF 1 Lobby Hotel (Sisi Jalan Mangga Besar 1) Rt. 001 Rw. 06, MAngga Besar  Taman Sari Kota Jakarta Barat 11160",
    "lat": -6.14622,
    "lng": 106.81689,
    "latitude": -6.14622,
    "longitude": 106.81689,
    "email": "store.ltc@familymartindonesia.com",
    "storePhone": "08118894892",
    "storeHead": "Cindy Rahmawati Dewi",
    "areaManager": "Arha Charisma Susila",
    "areaManagerEmail": "arha.susila@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0104",
    "name": "BAYWALK (PLUIT)",
    "type": "Housing",
    "city": "Jakarta Utara",
    "address": "Baywalk mall lt. Ground Blok GC 19 SD 26+Outdoor Jl. Pluit Karang Ayu Blok B1 Utara Jakarta Utara",
    "lat": -6.109150537645772,
    "lng": 106.77911401576264,
    "latitude": -6.109150537645772,
    "longitude": 106.77911401576264,
    "email": "store.baywalk@familymartindonesia.com",
    "storePhone": "08118894893",
    "storeHead": "Riyan Sujiandi",
    "areaManager": "Kurnia Romadhoni",
    "areaManagerEmail": "kurnia.romadhoni@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0105",
    "name": "MALL SEASON CITY",
    "type": "CVS",
    "city": "Jakarta Barat",
    "address": "Mall Season city gerbang utara",
    "lat": -6.15378,
    "lng": 106.79576,
    "latitude": -6.15378,
    "longitude": 106.79576,
    "email": "store.mallseasoncity@familymartindonesia.com",
    "storePhone": "08118894894",
    "storeHead": "Abu Bakar Rizal",
    "areaManager": "Kurnia Romadhoni",
    "areaManagerEmail": "kurnia.romadhoni@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0106",
    "name": "GAHARU KALIBATA CITY APARTEMEN",
    "type": "Housing",
    "city": "Jakarta Selatan",
    "address": "Apartemen Kalibata City Tower Gaharu unit AT.G CT.G1 Jl. Kalibata Raya No.1 Rawajati Pancoran Jakarta Selatan 12750",
    "lat": -6.25638,
    "lng": 106.85315,
    "latitude": -6.25638,
    "longitude": 106.85315,
    "email": "store.kalibatacity@familymartindonesia.com",
    "storePhone": "08118894895",
    "storeHead": "Yauma Febrina Wustho",
    "areaManager": "Fatmi Munajatul Inayah",
    "areaManagerEmail": "fatmi.inayah@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0107",
    "name": "MANGGA DUA SQUARE",
    "type": "CVS",
    "city": "Jakarta Utara",
    "address": "MAngga Dua Square (Gate 2) Jl. Gunung Sahari Raya No.1 Rt.0011 Rw.06 Pademangan Barat Jakarta Utara",
    "lat": -6.13877,
    "lng": 106.83155,
    "latitude": -6.13877,
    "longitude": 106.83155,
    "email": "store.mangga2square@familymartindonesia.com",
    "storePhone": "08118894896",
    "storeHead": "Aurora Salsabilah",
    "areaManager": "Arha Charisma Susila",
    "areaManagerEmail": "arha.susila@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0108",
    "name": "CILANDAK KKO",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Rest Area SPBU Cilandak 34-12507 Jalan Raya Cilandak KKO Pasar Minggu Jakarta Selatan",
    "lat": -6.29594,
    "lng": 106.81535,
    "latitude": -6.29594,
    "longitude": 106.81535,
    "email": "store.cilandakkko@familymartindonesia.com",
    "storePhone": "081197008337",
    "storeHead": "Tri Lastuti",
    "areaManager": "Ima Nur Aisyah",
    "areaManagerEmail": "ima.aisyah@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0110",
    "name": "GADING NIAS 2 (KELAPA GADING)",
    "type": "Housing",
    "city": "Jakarta Utara",
    "address": "Apartemen Gading Nias Residence Tower Alamanda Unit A/GF/01 Jl. Pegangsaan 2 No. 3 Kelapa gading",
    "lat": -6.153848,
    "lng": 106.916949,
    "latitude": -6.153848,
    "longitude": 106.916949,
    "email": "store.gadingnias2@familymartindonesia.com",
    "storePhone": "08118894903",
    "storeHead": "Muhamad Ryan Apriliana",
    "areaManager": "Rosita",
    "areaManagerEmail": "rosita@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0111",
    "name": "MEDITERANIA PALACE (KEMAYORAN)",
    "type": "Housing",
    "city": "Jakarta Pusat",
    "address": "Apartemen Mediterania Palace Residence Unit LG/B  Jl. Landas Pacu Selatan Blok A1 Kav.2 Jakarta Pusat 10630",
    "lat": -6.15533,
    "lng": 106.85304,
    "latitude": -6.15533,
    "longitude": 106.85304,
    "email": "store.meditkemayoran@familymartindonesia.com",
    "storePhone": "081113409238",
    "storeHead": "Rival Pratama",
    "areaManager": "Tri Mulyadi",
    "areaManagerEmail": "tri.mulyadi@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0113",
    "name": "MELAWAI",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Melawai Raya No.16 Rt, 004/Rw 01 Melawai Kebayoran Baru Jak sel 12160",
    "lat": -6.24474,
    "lng": 106.80003,
    "latitude": -6.24474,
    "longitude": 106.80003,
    "email": "store.melawai@familymartindonesia.com",
    "storePhone": "081112526642",
    "storeHead": "Syahroni",
    "areaManager": "Poltak Boy Martins Ramayanto Siburian",
    "areaManagerEmail": "poltak.siburian@familymartindonesia.com",
    "regionalManager": "Muhammad Esa Mulya Nugraha",
    "regionalManagerEmail": "esa.nugraha@familymartindonesia.com"
  },
  {
    "code": "0114",
    "name": "BELLAGIO (MEGA KUNINGAN)",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Belagio Mall Jl. Mega Kuningan Barat No.3 Kav E4 unit OG-01 Kuningan Timur Jakarta Selatan",
    "lat": -6.22733,
    "lng": 106.82429,
    "latitude": -6.22733,
    "longitude": 106.82429,
    "email": "store.bellagio@familymartindonesia.com",
    "storePhone": "081197008342",
    "storeHead": "Muhammad Fardyo",
    "areaManager": "Ahid",
    "areaManagerEmail": "ahid@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0115",
    "name": "LAPANGAN ROOS",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Lapangan Roos Raya No.36F Blok A Persil I Rt 001/Rw 01 Kelurahan Tebet Timur Kecamatan Tebet Jakarta Selatan",
    "lat": -6.22584,
    "lng": 106.85805,
    "latitude": -6.22584,
    "longitude": 106.85805,
    "email": "store.lapanganros@familymartindonesia.com",
    "storePhone": "08118894844",
    "storeHead": "Fadillah Olivia Rahmani",
    "areaManager": "Ikhwan Nurfalah",
    "areaManagerEmail": "ikhwan.nurfalah@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0116",
    "name": "JASA MARGA CAWANG",
    "type": "Koperasi",
    "city": "Jakarta Timur",
    "address": "Koperasi Jasa Marga Bakti Kantor Pusat  Jl, Duku VI Rt 008/ Rw 02 Kelurahan Duku Kecamatan Kramat Jati  Jakarta Timur",
    "lat": -6.29088,
    "lng": 106.87862,
    "latitude": -6.29088,
    "longitude": 106.87862,
    "email": "store.jasamarga@familymartindonesia.com",
    "storePhone": "081197008341",
    "storeHead": "Lutvi Febri Huri",
    "areaManager": "Fatmi Munajatul Inayah",
    "areaManagerEmail": "fatmi.inayah@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0117",
    "name": "SOPO DEL TOWER (MEGA KUNINGAN)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Sopo del Office Tower & Life Style  Lower Ground, unit LG-08 Jl. Mega Kuningan Barat III Lot 10.1-6  Kawasan Mega Kuningan Jakarta Selatan",
    "lat": -6.23017,
    "lng": 106.82407,
    "latitude": -6.23017,
    "longitude": 106.82407,
    "email": "store.sopodel@familymartindonesia.com",
    "storePhone": "081197008340",
    "storeHead": "Sekar Ayu Pratiwi",
    "areaManager": "Mohhamad Sofyan",
    "areaManagerEmail": "mohhamad.sofyan@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0118",
    "name": "CETENNIAL TOWER (SUDIRMAN)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Centenial Tower lt. LG Jl. Gatot Subroto Kav. 24-25 Jakarta Selatan",
    "lat": -6.23022,
    "lng": 106.82092,
    "latitude": -6.23022,
    "longitude": 106.82092,
    "email": "store.centenial@familymartindonesia.com",
    "storePhone": "081197008339",
    "storeHead": "Elok Aryani",
    "areaManager": "Amir",
    "areaManagerEmail": "amir@familymartindonesia.com",
    "regionalManager": "Muhammad Esa Mulya Nugraha",
    "regionalManagerEmail": "esa.nugraha@familymartindonesia.com"
  },
  {
    "code": "0119",
    "name": "ALAMANDA TOWER (TB SIMATUPANG)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Alamanda Tower Lt.Mezzanine Unit F Cilandak Barat Jakarta Selatan",
    "lat": -6.29125,
    "lng": 106.80436,
    "latitude": -6.29125,
    "longitude": 106.80436,
    "email": "store.alamandatower@familymartindonesia.com",
    "storePhone": "081197008338",
    "storeHead": "Riki Maulana",
    "areaManager": "Amir Ashari",
    "areaManagerEmail": "amir.ashari@familymartindonesia.com",
    "regionalManager": "Muhammad Esa Mulya Nugraha",
    "regionalManagerEmail": "esa.nugraha@familymartindonesia.com"
  },
  {
    "code": "0121",
    "name": "ADM PART CENTER CIBITUNG",
    "type": "Koperasi",
    "city": "Bekasi",
    "address": "Jl. Selayar Blok A-6 Kawasan Industri MM Kelurahan Mekar Wangi Kecamatan Cikarang Cibitung Bekasi 17529",
    "lat": -6.31116,
    "lng": 107.0902,
    "latitude": -6.31116,
    "longitude": 107.0902,
    "email": "store.admpartcenter@familymartindonesia.com",
    "storePhone": "081113010733",
    "storeHead": "Safi'i",
    "areaManager": "Rahmat Widodo",
    "areaManagerEmail": "rahmat.widodo@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0123",
    "name": "MSIG TOWER (SUDIRMAN)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Sinarmas MSIG Tower Jl. Jend Sudirman Kav 21 unit 6, Lower Ground Floor Jak Sel 12920",
    "lat": -6.21065,
    "lng": 106.82229,
    "latitude": -6.21065,
    "longitude": 106.82229,
    "email": "store.sinarmasmsig@familymartindonesia.com",
    "storePhone": "081113309499",
    "storeHead": "Putri Melani",
    "areaManager": "Lian Rush",
    "areaManagerEmail": "lian.rush@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0124",
    "name": "IFC 2 (SUDIRMAN)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "International Financial Tower Center-Jakarta Tower 2,unit P9 (09-06) Jl. Jend Sudirman Kav 22-23 jak sel 12920",
    "lat": -6.21155,
    "lng": 106.82133,
    "latitude": -6.21155,
    "longitude": 106.82133,
    "email": "store.ifc2@familymartindonesia.com",
    "storePhone": "08118008450",
    "storeHead": "Riyan Dermawan",
    "areaManager": "Rosita",
    "areaManagerEmail": "rosita@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0125",
    "name": "GRAND RUBINA (KUNINGAN)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Generali Tower at Gran Rubina Business Park Kawasan Rasuna Epicentrum – Lantai 1 Unit C Jakarta Selatan",
    "lat": -6.21975,
    "lng": 106.83334,
    "latitude": -6.21975,
    "longitude": 106.83334,
    "email": "store.granrubina@familymartindonesia.com",
    "storePhone": "081113010727",
    "storeHead": "Rizky Kamalludin",
    "areaManager": "Doni Ris Rinandar",
    "areaManagerEmail": "doni.rinandar@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0126",
    "name": "18 OFFICE PARK (TB SIMATUPANG)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "18th Tower A Unit GF-04 Jl.TB Simatupang No.18 Kebagusan Jakarta 12520",
    "lat": -6.2993,
    "lng": 106.8317,
    "latitude": -6.2993,
    "longitude": 106.8317,
    "email": "store.18thoffice@familymartindonesia.com",
    "storePhone": "08118008454",
    "storeHead": "Sheila Aprilia",
    "areaManager": "Ima Nur Aisyah",
    "areaManagerEmail": "ima.aisyah@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0127",
    "name": "CIPUTRA PURI TRISULA (PURI IND",
    "type": "Office",
    "city": "Jakarta Barat",
    "address": "Tokopedia Care Tower - Ciputra International Office Area G-02 & G-03  Jalan Lingkar Luar Barat Blok A No. 1 Jakarta Barat",
    "lat": -6.173296,
    "lng": 106.730627,
    "latitude": -6.173296,
    "longitude": 106.730627,
    "email": "store.ciputratrisula@familymartindonesia.com",
    "storePhone": "081113309497",
    "storeHead": "Marzia Aditama",
    "areaManager": "Muhamad Ismail",
    "areaManagerEmail": "muhamad.ismail@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0129",
    "name": "RDTX TOWER (KUNINGAN)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "RDTX Tower Basemant Jl. Prof.Dr.Satrio KAv E IV No.6 Mega Kuningan Jakarta 12950",
    "lat": -6.22479,
    "lng": 106.82547,
    "latitude": -6.22479,
    "longitude": 106.82547,
    "email": "store.rdtx@familymartindonesia.com",
    "storePhone": "08118008453",
    "storeHead": "Muhammad Syafa Adiansyah",
    "areaManager": "Ahid",
    "areaManagerEmail": "ahid@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0130",
    "name": "T2D BANDARA SOEKARNO HATTA",
    "type": "Airport",
    "city": "Tangerang",
    "address": "Bandara Soekarno – Hatta Terminal 2 D Lantai Departure – Unit FB B",
    "lat": -6.12248,
    "lng": 106.6526,
    "latitude": -6.12248,
    "longitude": 106.6526,
    "email": "store.terminal2d@familymartindonesia.com",
    "storePhone": "08118008452",
    "storeHead": "Risa Haloho",
    "areaManager": "Iqbal Muflih",
    "areaManagerEmail": "iqbal.muflih@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0132",
    "name": "AKR TOWER (KEBON JERUK)",
    "type": "Office",
    "city": "Jakarta Barat",
    "address": "AKR Tower Galery West Level Ground Floor unit 06  Jl. Panjang No. 5 Kebon Jeruk Jakarta Barat 11530",
    "lat": -6.19136,
    "lng": 106.76756,
    "latitude": -6.19136,
    "longitude": 106.76756,
    "email": "store.akr@familymartindonesia.com",
    "storePhone": "081113010730",
    "storeHead": "Samuel Marolopan",
    "areaManager": "Abdul Khair",
    "areaManagerEmail": "abdul.khair@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0133",
    "name": "MENARA IMPERIUM (KUNINGAN)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Menara Imperium Ruang Kantor LG 02 Jl. HR. Rasuna Said kav. 1 Jakarta 12980",
    "lat": -6.21026,
    "lng": 106.83153,
    "latitude": -6.21026,
    "longitude": 106.83153,
    "email": "store.imperium@familymartindonesia.com",
    "storePhone": "081113015625",
    "storeHead": "Listi Pebriyanti",
    "areaManager": "Doni Ris Rinandar",
    "areaManagerEmail": "doni.rinandar@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0134",
    "name": "WISMA GKBI (SUDIRMAN)",
    "type": "Office",
    "city": "Jakarta Pusat",
    "address": "Jl. Jend. Sudirman No.28, RT.14/RW.1 Bendungan Hilir, Tanah Abang Jakarta Pusat 10210",
    "lat": -6.21742,
    "lng": 106.81297,
    "latitude": -6.21742,
    "longitude": 106.81297,
    "email": "store.gkbi@familymartindonesia.com",
    "storePhone": "081113104754",
    "storeHead": "Gathan Prabaskara",
    "areaManager": "Demas Ramanda",
    "areaManagerEmail": "demas.ramanda@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0135",
    "name": "WISMA MULIA 2 (GATOT SUBROTO)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Wisma Mulia 2 Suite G-05 Jl. Jendral Gatot SubrotoNo.40 Jakarta 12710",
    "lat": -6.23427,
    "lng": 106.82214,
    "latitude": -6.23427,
    "longitude": 106.82214,
    "email": "store.fmwismamulia2@familymartindonesia.com",
    "storePhone": "081113015639",
    "storeHead": "Rahma Indriyani",
    "areaManager": "Amir",
    "areaManagerEmail": "amir@familymartindonesia.com",
    "regionalManager": "Muhammad Esa Mulya Nugraha",
    "regionalManagerEmail": "esa.nugraha@familymartindonesia.com"
  },
  {
    "code": "0136",
    "name": "CAPITAL PLACE (GATOT SUBROTO)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Capital Place Shop C8 Capital Place Retail Podium Jl. Jendral Gatot Subroto Kav.18 Jakarta Selatan",
    "lat": -6.23227,
    "lng": 106.82037,
    "latitude": -6.23227,
    "longitude": 106.82037,
    "email": "store.capitalplace@familymartindonesia.com",
    "storePhone": "081113015638",
    "storeHead": "Muhammad Hifki Maulid",
    "areaManager": "Amir",
    "areaManagerEmail": "amir@familymartindonesia.com",
    "regionalManager": "Muhammad Esa Mulya Nugraha",
    "regionalManagerEmail": "esa.nugraha@familymartindonesia.com"
  },
  {
    "code": "0137",
    "name": "MENARA GLOBAL (GATOT SUBROTO)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Jalan Jend. Gatot Subroto Kav. 27, RT.03 / RW.03  Jakarta Selatan 12950",
    "lat": -6.23162,
    "lng": 106.82143,
    "latitude": -6.23162,
    "longitude": 106.82143,
    "email": "store.menaraglobal@familymartindonesia.com",
    "storePhone": "081113015645",
    "storeHead": "Amelia Aprilliani",
    "areaManager": "Amir",
    "areaManagerEmail": "amir@familymartindonesia.com",
    "regionalManager": "Muhammad Esa Mulya Nugraha",
    "regionalManagerEmail": "esa.nugraha@familymartindonesia.com"
  },
  {
    "code": "0138",
    "name": "SMESCO (GATOT SUBROTO)",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Gatot Subroto No.kav. 94, RT.11/RW.3 Pancoran, Kota Jakarta Selatan Daerah Khusus Ibukota Jakarta 12780",
    "lat": -6.24205,
    "lng": 106.83645,
    "latitude": -6.24205,
    "longitude": 106.83645,
    "email": "store.smesco@familymartindonesia.com",
    "storePhone": "081119267415",
    "storeHead": "Dhea Angraini",
    "areaManager": "Amir",
    "areaManagerEmail": "amir@familymartindonesia.com",
    "regionalManager": "Muhammad Esa Mulya Nugraha",
    "regionalManagerEmail": "esa.nugraha@familymartindonesia.com"
  },
  {
    "code": "0139",
    "name": "SIGNATURE PARK (MT HARYONO)",
    "type": "Housing",
    "city": "Jakarta Timur",
    "address": "Jl. Letjen M.T. Haryono No.Kav.20, RT.4/RW.1, Cawang, Kramatjati, Kota Jakarta Timur, Daerah Khusus Ibukota Jakarta 13630",
    "lat": -6.24455,
    "lng": 106.86631,
    "latitude": -6.24455,
    "longitude": 106.86631,
    "email": "store.signaturepark@familymartindonesia.com",
    "storePhone": "081113700185",
    "storeHead": "Risca Sita Dewi",
    "areaManager": "Reinaldi",
    "areaManagerEmail": "reinaldi@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0141",
    "name": "SEQUIS TOWER (SCBD)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "JL. Jenderal Sudirman No. 71, Lantai B I ( B 1- 01 A-B ) Kebayoran Baru Jakarta Selatan 12190",
    "lat": -6.22545,
    "lng": 106.80727,
    "latitude": -6.22545,
    "longitude": 106.80727,
    "email": "store.sequistower@familymartindonesia.com",
    "storePhone": "081196509726",
    "storeHead": "Putri Andriani",
    "areaManager": "Ardianto Prayogo",
    "areaManagerEmail": "ardianto.prayogo@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0142",
    "name": "MENARA SENTRAYA (BLOK M)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Menara Sentraya LG Floor Unit LG - A2 Jl Iskandarsyah II No.2 Melawai, Kebayoran Baru Jakarta 12160",
    "lat": -6.24488,
    "lng": 106.80368,
    "latitude": -6.24488,
    "longitude": 106.80368,
    "email": "store.menarasentraya@familymartindonesia.com",
    "storePhone": "081113900758",
    "storeHead": "Gita Anggun Lestari",
    "areaManager": "Poltak Boy Martins Ramayanto Siburian",
    "areaManagerEmail": "poltak.siburian@familymartindonesia.com",
    "regionalManager": "Muhammad Esa Mulya Nugraha",
    "regionalManagerEmail": "esa.nugraha@familymartindonesia.com"
  },
  {
    "code": "0143",
    "name": "PURI MANSION (PURI INDAH)",
    "type": "FamiSuper",
    "city": "Jakarta Barat",
    "address": "Jl. Lingkar Luar, Tower Crystal Lantai Ground Floor, RT 002 RW 001 Kembangan, Jakarta Barat 11610",
    "lat": -6.18275,
    "lng": 106.7286,
    "latitude": -6.18275,
    "longitude": 106.7286,
    "email": "store.purimansion@familymartindonesia.com",
    "storePhone": "081196903176",
    "storeHead": "Hesty Murtisari",
    "areaManager": "Satrio Handoyo",
    "areaManagerEmail": "satrio.handoyo@familymartindonesia.com",
    "regionalManager": "Sariyo, SS",
    "regionalManagerEmail": "sariyo@familymartindonesia.com"
  },
  {
    "code": "0144",
    "name": "GADING RIVER VIEW (KELAPA GADI",
    "type": "Housing",
    "city": "Jakarta Utara",
    "address": "Jl. Raya Bukit Gading Boulevard, Tower Miami Bay Unit GF MBK 01 – GF, RT 018 RW 008 Kelapa Gading, Jakarta Utara 14240",
    "lat": -6.1492798669876025,
    "lng": 106.89035943032592,
    "latitude": -6.1492798669876025,
    "longitude": 106.89035943032592,
    "email": "store.gadingriverview@familymartindonesia.com",
    "storePhone": "081113900759",
    "storeHead": "Rika Adela",
    "areaManager": "Abdul Wahed",
    "areaManagerEmail": "abdul.wahed@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0145",
    "name": "ERAJAYA (BANDENGAN)",
    "type": "Koperasi",
    "city": "Jakarta Barat",
    "address": "Kantor Pusat Erajaya Ground Floor, Jl Bandengan Selatann No. 20 Pekojan Tambora - Jakarta Barat",
    "lat": -6.13658,
    "lng": 106.80382,
    "latitude": -6.13658,
    "longitude": 106.80382,
    "email": "store.erajaya@familymartindonesia.com",
    "storePhone": "081113700186",
    "storeHead": "Maulidah Fitriah",
    "areaManager": "Arha Charisma Susila",
    "areaManagerEmail": "arha.susila@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0146",
    "name": "MENARA BNI (PEJOMPONGAN)",
    "type": "Office",
    "city": "Jakarta Pusat",
    "address": "Menara BNI Pejompongan Jl. Pejompongan Raya No. 24 Lantai Basement 1 Tanah Abang, Jakarta Pusat 1021",
    "lat": -6.20338,
    "lng": 106.80386,
    "latitude": -6.20338,
    "longitude": 106.80386,
    "email": "store.bnipejompongan@familymartindonesia.com",
    "storePhone": "081197805703",
    "storeHead": "Silvia Fitriani",
    "areaManager": "Abdul Khair",
    "areaManagerEmail": "abdul.khair@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0148",
    "name": "MULTIVISION TOWER (KUNINGAN)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Jl. Kuningan Mulia Lot 9B Lantai Basement 1, Setiabudi Jakarta Selatan 12980",
    "lat": -6.21206,
    "lng": 106.83378,
    "latitude": -6.21206,
    "longitude": 106.83378,
    "email": "store.multivisiontower@familymartindonesia.com",
    "storePhone": "081113703760",
    "storeHead": "Sarah Soleha",
    "areaManager": "Doni Ris Rinandar",
    "areaManagerEmail": "doni.rinandar@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0151",
    "name": "KUBIKAHOMY (BSD)",
    "type": "Housing",
    "city": "Tangerang",
    "address": "Kawasan Edutown Kav. Dormitory Lot. B-8, Bumi Serpong Damai (BSD) Lt. GF - Unit Commercial 01-02 Pagedangan Banten Tangerang Selatan 15339",
    "lat": -6.3033,
    "lng": 106.63777,
    "latitude": -6.3033,
    "longitude": 106.63777,
    "email": "store.kubikahomy@familymartindonesia.com",
    "storePhone": "081113700817",
    "storeHead": "Okta Dwilistianto",
    "areaManager": "Vindia Wulandari",
    "areaManagerEmail": "vindia.wulandari@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0152",
    "name": "POIN SQUARE",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. R.A Kartini No.1 (Shopping Mall & Apartment) Lantai UG No. 59-63, Lebak Bulus Cilandak  Jakarta Selatan 12440",
    "lat": -6.29005,
    "lng": 106.77827,
    "latitude": -6.29005,
    "longitude": 106.77827,
    "email": "store.poinssquare@familymartindonesia.com",
    "storePhone": "081113409233",
    "storeHead": "Salsa Razas Mahesa",
    "areaManager": "Poltak Boy Martins Ramayanto Siburian",
    "areaManagerEmail": "poltak.siburian@familymartindonesia.com",
    "regionalManager": "Muhammad Esa Mulya Nugraha",
    "regionalManagerEmail": "esa.nugraha@familymartindonesia.com"
  },
  {
    "code": "0153",
    "name": "PURI MATARI 2 (SETIA BUDI)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Gedung Puri Matari 2 Jl. HR. Rasuna Said Kav. H1-2 Unit Ground Floor Setiabudi Jakarta Selatan 12920",
    "lat": -6.21381,
    "lng": 106.82915,
    "latitude": -6.21381,
    "longitude": 106.82915,
    "email": "store.purimatari2@familymartindonesia.com",
    "storePhone": "081196009133",
    "storeHead": "Ulfa Syafitri",
    "areaManager": "Lian Rush",
    "areaManagerEmail": "lian.rush@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0154",
    "name": "ASTRA INTERNATIONAL (SUNTER)",
    "type": "Koperasi",
    "city": "Jakarta Utara",
    "address": "Gedung Astra International Jl. Gaya Motor Raya Nomor 8 Sunter II Unit Ground Floor Tanjung Priok Jakarta Utara 14330",
    "lat": -6.13593,
    "lng": 106.88691,
    "latitude": -6.13593,
    "longitude": 106.88691,
    "email": "store.astrainternational@familymartindonesia.com",
    "storePhone": "081113905630",
    "storeHead": "Syavira Zaurelia Azzura",
    "areaManager": "Rahmat Widodo",
    "areaManagerEmail": "rahmat.widodo@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0155",
    "name": "MANGKULUHUR CITY (GATOT SUBROT",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Jl. Jendral Gatot Subroto Kav. 1-3 Unit Basement 02 No. 03 A, Setiabudi Jakarta Selatan 12930",
    "lat": -6.22102,
    "lng": 106.81428,
    "latitude": -6.22102,
    "longitude": 106.81428,
    "email": "store.mangkuluhurcity@familymartindonesia.com",
    "storePhone": "08119948257",
    "storeHead": "Aliscia Saleha",
    "areaManager": "Ahid",
    "areaManagerEmail": "ahid@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0157",
    "name": "HK TOWER (MT HARYONO)",
    "type": "Office",
    "city": "Jakarta Timur",
    "address": "HK Office Tower, Jl. MT Haryono Kav. 7-8, Jatinegara Jakarta Timur 13340",
    "lat": -6.24294,
    "lng": 106.86483,
    "latitude": -6.24294,
    "longitude": 106.86483,
    "email": "store.hkoffice@familymartindonesia.com",
    "storePhone": "08119948259",
    "storeHead": "Risma Setia Ningrum",
    "areaManager": "Ikhwan Nurfalah",
    "areaManagerEmail": "ikhwan.nurfalah@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0158",
    "name": "BRANZ (BSD)",
    "type": "Housing",
    "city": "Tangerang",
    "address": "Branz BSD, KSO Pembangunan Tangerang 55F Jl. Grand Boulevard Kav. 55 F BSD City Unit L1.N.17, Pagedangan Banten Tangerang 15339",
    "lat": -6.299917744841014,
    "lng": 106.64312777343531,
    "latitude": -6.299917744841014,
    "longitude": 106.64312777343531,
    "email": "store.branzbsd@familymartindonesia.com",
    "storePhone": "081196913180",
    "storeHead": "Tiara Oktaviani",
    "areaManager": "Vindia Wulandari",
    "areaManagerEmail": "vindia.wulandari@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0159",
    "name": "MRT BENDUNGAN HILIR",
    "type": "Public Area",
    "city": "Jakarta Pusat",
    "address": "Stasiun MRT Bendungan Hilir, Jl. Layang Non-Tol Kp.Melayu-Tanah Abang, RT.10/RW.11, Unit BNH 02, Setiabudi Jakarta Selatan 10250",
    "lat": -6.21492,
    "lng": 106.81785,
    "latitude": -6.21492,
    "longitude": 106.81785,
    "email": "store.mrtbendunganhilir@familymartindonesia.com",
    "storePhone": "081196209418",
    "storeHead": "Jihan Saidah Putri",
    "areaManager": "Demas Ramanda",
    "areaManagerEmail": "demas.ramanda@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0160",
    "name": "MRT LEBAK BULUS",
    "type": "Public Area",
    "city": "Jakarta Selatan",
    "address": "Stasiun MRT Lebak Bulus, Jl. Lebak Bulus Raya No.3, RT.3/RW.2, Unit LBB 02, Cilandak Jakarta Selatan 12440",
    "lat": -6.29044,
    "lng": 106.77642,
    "latitude": -6.29044,
    "longitude": 106.77642,
    "email": "store.mrtlebakbulus@familymartindonesia.com",
    "storePhone": "081113309494",
    "storeHead": "Hilmi Ferdian Hafit",
    "areaManager": "Poltak Boy Martins Ramayanto Siburian",
    "areaManagerEmail": "poltak.siburian@familymartindonesia.com",
    "regionalManager": "Muhammad Esa Mulya Nugraha",
    "regionalManagerEmail": "esa.nugraha@familymartindonesia.com"
  },
  {
    "code": "0161",
    "name": "HAMPTONS PARK (CILANDAK)",
    "type": "Housing",
    "city": "Jakarta Selatan",
    "address": "Jl. Terogong Raya No. 18, Unit Lobby Utama Tower A, TA/GF/11 RT 10/RW 10, Cilandak Jakarta Selatan 12430",
    "lat": -6.28197,
    "lng": 106.7907,
    "latitude": -6.28197,
    "longitude": 106.7907,
    "email": "store.hamptonspark@familymartindonesia.com",
    "storePhone": "08119948258",
    "storeHead": "Yuni Maulina",
    "areaManager": "Rhobbyatin Muhlida",
    "areaManagerEmail": "rhobbyatin.muhlida@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0162",
    "name": "GADING ICON (PULO GADUNG)",
    "type": "Housing",
    "city": "Jakarta Timur",
    "address": "The Oak Apartment Jl. Perintis Kemerdekaan Komp Pertokoan Pulo Mas Blok VIII Unit No. 10 Ruko Tower B, Pulo Gadung Jakarta Timur 13260",
    "lat": -6.18124,
    "lng": 106.90451,
    "latitude": -6.18124,
    "longitude": 106.90451,
    "email": "store.gadingicon@familymartindonesia.com",
    "storePhone": "081196311791",
    "storeHead": "Cinta Imani Ramadhina",
    "areaManager": "Arha Charisma Susila",
    "areaManagerEmail": "arha.susila@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0163",
    "name": "MAPLE PARK (SUNTER)",
    "type": "Housing",
    "city": "Jakarta Utara",
    "address": "Apartemen Maple Park, Unit TB/G/R A-803 dan A-805, Jl. HBR Motik/Sunter Muara Raya Blok A No. 3-4 Tanjung Priok Jakarta Utara 14350",
    "lat": -6.14951,
    "lng": 106.85742,
    "latitude": -6.14951,
    "longitude": 106.85742,
    "email": "store.maplepark@familymartindonesia.com",
    "storePhone": "081196912764",
    "storeHead": "Juanah",
    "areaManager": "Tri Mulyadi",
    "areaManagerEmail": "tri.mulyadi@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0164",
    "name": "JUANDA",
    "type": "CVS",
    "city": "Jakarta Pusat",
    "address": "Jalan Pintu Air Raya No. 1 Raffles Square Lantai Dasar Blok B4 & B5, Sawah Besar Jakarta Pusat 10710",
    "lat": -6.16679,
    "lng": 106.83091,
    "latitude": -6.16679,
    "longitude": 106.83091,
    "email": "store.juanda@familymartindonesia.com",
    "storePhone": "081112526641",
    "storeHead": "Desy Puspita Triwulandari",
    "areaManager": "Arha Charisma Susila",
    "areaManagerEmail": "arha.susila@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0165",
    "name": "KOTA AYODHYA (TANGERANG)",
    "type": "Housing",
    "city": "Tangerang",
    "address": "Jl. MH Thamrin No. 17 Unit Tower Coral C-05  Tangerang Banten 15117",
    "lat": -6.19891,
    "lng": 106.63123,
    "latitude": -6.19891,
    "longitude": 106.63123,
    "email": "store.ayodhya@familymartindonesia.com",
    "storePhone": "081196913179",
    "storeHead": "Dafa Abdurrahman",
    "areaManager": "Ahmad Subhan Maulana",
    "areaManagerEmail": "ahmad.maulana@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0166",
    "name": "PURI ORCHARD (PURI INDAH)",
    "type": "Housing",
    "city": "Jakarta Barat",
    "address": "Apartemen Puri Orchard Ruko G No. 23 Jl. Lingkar Luar Barat/Jl. Al-Barkah, Cengkareng Jakarta Barat 11740",
    "lat": -6.165595897586573,
    "lng": 106.72887855092442,
    "latitude": -6.165595897586573,
    "longitude": 106.72887855092442,
    "email": "store.puriorchard@familymartindonesia.com",
    "storePhone": "081197704030",
    "storeHead": "Mardhika Kusumah",
    "areaManager": "Muhamad Ismail",
    "areaManagerEmail": "muhamad.ismail@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0168",
    "name": "THE TOWER (GATOT SUBROTO)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "The Tower, Jl. Jend Gatot Soebroto Lot 12 B1 Unit B, Setiabudi Jakarta Selatan 12930",
    "lat": -6.22544,
    "lng": 106.81683,
    "latitude": -6.22544,
    "longitude": 106.81683,
    "email": "store.thetower@familymartindonesia.com",
    "storePhone": "081113200454",
    "storeHead": "Rafly Apriliyanto",
    "areaManager": "Ahid",
    "areaManagerEmail": "ahid@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0169",
    "name": "GROGOL",
    "type": "CVS",
    "city": "Jakarta Barat",
    "address": "Jl. Dr. Susilo Raya No. 26A, Grogol Petamburan Jakarta Barat 11450",
    "lat": -6.16589,
    "lng": 106.79253,
    "latitude": -6.16589,
    "longitude": 106.79253,
    "email": "store.grogol@familymartindonesia.com",
    "storePhone": "081197700053",
    "storeHead": "Denis Satrianes",
    "areaManager": "Muhammad Fadil",
    "areaManagerEmail": "muhammad.fadil@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0170",
    "name": "FRASER PLACE (SETIABUDI)",
    "type": "Housing",
    "city": "Jakarta Selatan",
    "address": "Jl. Setiabudi Selatan Raya No. 2, Unit Basement 1 RT 018 / RW 02, Setiabudi Jakarta Selatan 12920",
    "lat": -6.21557,
    "lng": 106.829,
    "latitude": -6.21557,
    "longitude": 106.829,
    "email": "store.frasertower@familymartindonesia.com",
    "storePhone": "081113309490",
    "storeHead": "Firda Rihadatul Aysy Nashrillah",
    "areaManager": "Doni Ris Rinandar",
    "areaManagerEmail": "doni.rinandar@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0171",
    "name": "ENERGY BUILDING (SUDIRMAN)",
    "type": "Office Booth",
    "city": "Jakarta Selatan",
    "address": "The Energy Building, SCBD lot 11A Jl. Jend. Sudirman kav. 52 – 53, Foodcourt Basement 1 Bakery Counter Kebayoran Baru Jakarta Selatan 12190",
    "lat": -6.22575,
    "lng": 106.80652,
    "latitude": -6.22575,
    "longitude": 106.80652,
    "email": "store.energybuilding@familymartindonesia.com",
    "storePhone": "081196913683",
    "storeHead": "Dhea Salsabila Naswa",
    "areaManager": "Ardianto Prayogo",
    "areaManagerEmail": "ardianto.prayogo@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0172",
    "name": "THE MANHATTAN (TB SIMATUPANG)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "The Manhattan Square -  Mid Tower Jl. TB. Simatupang Kav. 1 S, Lantai Mezzanine (Unit B1) Pasar Minggu Jakarta Selatan 12560",
    "lat": -6.290393205273933,
    "lng": 106.8106898869287,
    "latitude": -6.290393205273933,
    "longitude": 106.8106898869287,
    "email": "store.manhattansquare@familymartindonesia.com",
    "storePhone": "081113017564",
    "storeHead": "Susanti",
    "areaManager": "Amir Ashari",
    "areaManagerEmail": "amir.ashari@familymartindonesia.com",
    "regionalManager": "Muhammad Esa Mulya Nugraha",
    "regionalManagerEmail": "esa.nugraha@familymartindonesia.com"
  },
  {
    "code": "0173",
    "name": "MALL LOTTE SHOPPING AVENUE",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Jl. Prof. Dr. Satrio Kav. 3-5 Lantai B1 - 01 Setiabudi Jakarta Selatan 12940",
    "lat": -6.22388,
    "lng": 106.8234,
    "latitude": -6.22388,
    "longitude": 106.8234,
    "email": "store.lotteshoppingavenue@familymartindonesia.com",
    "storePhone": "081113200455",
    "storeHead": "Zandra Wahyu Nugraha",
    "areaManager": "Ahid",
    "areaManagerEmail": "ahid@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0174",
    "name": "FMI SUDIRMAN 7.8",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Sudirman 78, Lantai Ground Floor, Unit Retail 01  Jl. Jenderal Sudirman Kav. 7-8, RT.9/RW.11, Karet Tengsin, Kecamatan Tanah Abang Jakarta Pusat 10220",
    "lat": -6.20726,
    "lng": 106.82025,
    "latitude": -6.20726,
    "longitude": 106.82025,
    "email": "store.sudirman7.8@familymartindonesia.com",
    "storePhone": "081196512438",
    "storeHead": "Hasnah Nabila",
    "areaManager": "Rosita",
    "areaManagerEmail": "rosita@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0176",
    "name": "THE KENSINGTON ROYAL (KELAPA G",
    "type": "Housing",
    "city": "Jakarta Utara",
    "address": "Jl. Boulevard Kelapa Gading, Unit Retail 1 – GF, Kelapa Gading Jakarta Utara 14240",
    "lat": -6.17271,
    "lng": 106.89569,
    "latitude": -6.17271,
    "longitude": 106.89569,
    "email": "store.kensingtonroyal@familymartindonesia.com",
    "storePhone": "081113020600",
    "storeHead": "Rasid Sidiq Qosthalani",
    "areaManager": "Abdul Wahed",
    "areaManagerEmail": "abdul.wahed@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0177",
    "name": "BINTARO PARK VIEW (BINTARO)",
    "type": "Housing",
    "city": "Jakarta Selatan",
    "address": "Jl. Bintaro Permai Raya No. 34, Tower A - Lantai 1 Pesanggrahan Jakarta Selatan 12330",
    "lat": -6.25799,
    "lng": 106.75875,
    "latitude": -6.25799,
    "longitude": 106.75875,
    "email": "store.bintaropark@familymartindonesia.com",
    "storePhone": "081113018845",
    "storeHead": "Reyhan Jimoh Hartoyo",
    "areaManager": "Alvi Naldi",
    "areaManagerEmail": "alvi.naldi@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0178",
    "name": "RS CAROLUS SALEMBA",
    "type": "Hotel/ Rumah Sakit",
    "city": "Jakarta Pusat",
    "address": "Rumah Sakit Saint Carolus Jl. Salemba Raya No. 41, Lantai Dasar Samping IGD Senen Jakarta Pusat 10440",
    "lat": -6.19553,
    "lng": 106.85123,
    "latitude": -6.19553,
    "longitude": 106.85123,
    "email": "store.carolus@familymartindonesia.com",
    "storePhone": "081113510176",
    "storeHead": "Keishya Bintang Ananda",
    "areaManager": "Taufiq Qurohman",
    "areaManagerEmail": "taufiq.qurohman@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0179",
    "name": "SLIPI APARTEMEN",
    "type": "Housing",
    "city": "Jakarta Barat",
    "address": "Apartemen Slipi Tower II Jl. Letjend S. Parman Kav. 22-24, Lantai Dasar Unit Toko 3, Palmerah Jakarta Barat 11410",
    "lat": -6.20068,
    "lng": 106.79826,
    "latitude": -6.20068,
    "longitude": 106.79826,
    "email": "store.aptslipi@familymartindonesia.com",
    "storePhone": "081113020602",
    "storeHead": "Nuril Fajril Azmi",
    "areaManager": "Abdul Khair",
    "areaManagerEmail": "abdul.khair@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0180",
    "name": "TULIP KALIBATA CITY APARTEMEN",
    "type": "Housing",
    "city": "Jakarta Selatan",
    "address": "Jl. Kalibata Raya Tower Tulip, Unit T-SH 06, Pancoran Jakarta Selatan 12750",
    "lat": -6.25639,
    "lng": 106.85041,
    "latitude": -6.25639,
    "longitude": 106.85041,
    "email": "store.kalibatatulip@familymartindonesia.com",
    "storePhone": "081113509614",
    "storeHead": "Resa Monica",
    "areaManager": "Fatmi Munajatul Inayah",
    "areaManagerEmail": "fatmi.inayah@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0181",
    "name": "GREEN PARK OFFICE (BSD)",
    "type": "Office",
    "city": "Tangerang",
    "address": "BSD Green Office Park 1 Basement 1 Jl. BSD Grand Boulevard, Cisauk Tangerang 15345",
    "lat": -6.30201,
    "lng": 106.6498,
    "latitude": -6.30201,
    "longitude": 106.6498,
    "email": "store.bsdgop@familymartindonesia.com",
    "storePhone": "081119268660",
    "storeHead": "Revi Aullia Sari",
    "areaManager": "Vindia Wulandari",
    "areaManagerEmail": "vindia.wulandari@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0182",
    "name": "AHMAD DAHLAN",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Gandaria Tengah III No. 01, Kel. Kramat Pela Kec. Kebayoran Baru Kramat Pela Jakarta Selatan 12130",
    "lat": -6.24664,
    "lng": 106.79186,
    "latitude": -6.24664,
    "longitude": 106.79186,
    "email": "store.ahmaddahlan@familymartindonesia.com",
    "storePhone": "081113509026",
    "storeHead": "Putri Wahyuningsih",
    "areaManager": "Poltak Boy Martins Ramayanto Siburian",
    "areaManagerEmail": "poltak.siburian@familymartindonesia.com",
    "regionalManager": "Muhammad Esa Mulya Nugraha",
    "regionalManagerEmail": "esa.nugraha@familymartindonesia.com"
  },
  {
    "code": "0184",
    "name": "BASSURA CITY (JATINEGARA)",
    "type": "Housing",
    "city": "Jakarta Timur",
    "address": "Kawasan Superblok Apartemen Bassura City, Tower Heliconia Lantai 1 Zone B, Jatinegara Jakarta Timur 13410",
    "lat": -6.22337,
    "lng": 106.87954,
    "latitude": -6.22337,
    "longitude": 106.87954,
    "email": "store.bassura@familymartindonesia.com",
    "storePhone": "081113709919",
    "storeHead": "Anila",
    "areaManager": "Febri Yanti Samsiari",
    "areaManagerEmail": "febri.samsiari@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0185",
    "name": "VETERAN",
    "type": "Housing",
    "city": "Jakarta Selatan",
    "address": "Jl. RC. Veteran K-8 Tanah Kusir, Pesanggrahan Jakarta Selatan 12330",
    "lat": -6.2577,
    "lng": 106.76831,
    "latitude": -6.2577,
    "longitude": 106.76831,
    "email": "store.veteran@familymartindonesia.com",
    "storePhone": "081113409236",
    "storeHead": "Aji Mizanul Kirom",
    "areaManager": "Alvi Naldi",
    "areaManagerEmail": "alvi.naldi@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0186",
    "name": "ASG TOWER (PIK)",
    "type": "Office",
    "city": "Jakarta Utara",
    "address": "Agung Sedayu Grup Office Tower Jl. Pantai Indah Kapuk Boulevard, Unit ASGO - P7 Area Parkir Penjaringan Jakarta Utara 14470",
    "lat": -6.11019,
    "lng": 106.73927,
    "latitude": -6.11019,
    "longitude": 106.73927,
    "email": "store.asgo@familymartindonesia.com",
    "storePhone": "081113707552",
    "storeHead": "Akhdanul Aulia",
    "areaManager": "Kurnia Romadhoni",
    "areaManagerEmail": "kurnia.romadhoni@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0187",
    "name": "GOLD COAST (PIK)",
    "type": "Housing",
    "city": "Jakarta Utara",
    "address": "Apartemen Gold Coast, Jl. Pantai Indah Utara 1 Unit Tower Atlantic, Penjaringan Jakarta Utara 14470",
    "lat": -6.10175,
    "lng": 106.73838,
    "latitude": -6.10175,
    "longitude": 106.73838,
    "email": "store.goldcoast@familymartindonesia.com",
    "storePhone": "081113709929",
    "storeHead": "Muhamad Fitriyanto S",
    "areaManager": "Kurnia Romadhoni",
    "areaManagerEmail": "kurnia.romadhoni@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0188",
    "name": "SAHID SUDIRMAN APARTEMEN",
    "type": "Office",
    "city": "Jakarta Pusat",
    "address": "Sahid Sudirman Residence Jl. Jendral Sudirman No. 86, Unit Retail LG-07/OFF, Tanah Abang Jakarta Pusat 10220",
    "lat": -6.21,
    "lng": 106.81955,
    "latitude": -6.21,
    "longitude": 106.81955,
    "email": "store.sahidsudirman@familymartindonesia.com",
    "storePhone": "081113609622",
    "storeHead": "Annisa Nurul Fajriati",
    "areaManager": "Rosita",
    "areaManagerEmail": "rosita@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0189",
    "name": "COHIVE (MEGA KUNINGAN)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Co-Retail Area CoHive 101, Jl. Mega Kuningan Barat Blok E.4.7 No.1, Retail Area : CoHive 101/GF, Setiabudi Jakarta Selatan 12950",
    "lat": -6.22618,
    "lng": 106.82514,
    "latitude": -6.22618,
    "longitude": 106.82514,
    "email": "store.cohivekuningan@familymartindonesia.com",
    "storePhone": "081113709918",
    "storeHead": "Wulan Daratista",
    "areaManager": "Ahid",
    "areaManagerEmail": "ahid@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0192",
    "name": "PURI TELUK JAMBE 2 KARAWANG",
    "type": "Koperasi",
    "city": "Karawang",
    "address": "Perum Peruri Blok B1 No. 53, RT 008 RW 006 Desa Sirnabaya, Kec. Teluk Jambe Timur, Teluk Jambe Timur Karawang 41361",
    "lat": -6.33372,
    "lng": 107.3046,
    "latitude": -6.33372,
    "longitude": 107.3046,
    "email": "store.telukjambe2@familymartindonesia.com",
    "storePhone": "081113709659",
    "storeHead": "Nina",
    "areaManager": "Nuryaman",
    "areaManagerEmail": "nuryaman@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0193",
    "name": "MENARA JAMSOSTEK (GATOT SUBROT",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Gedung Menara Jamsostek, Jl. Jendral Gatot Subroto No.38, Lantai 1 Menara Selatan, Mampang Prapatan Jakarta Selatan 12710",
    "lat": -6.23383,
    "lng": 106.82167,
    "latitude": -6.23383,
    "longitude": 106.82167,
    "email": "store.menarajamsostek@familymartindonesia.com",
    "storePhone": "081113709920",
    "storeHead": "Firdausi Nuzullah",
    "areaManager": "Amir",
    "areaManagerEmail": "amir@familymartindonesia.com",
    "regionalManager": "Muhammad Esa Mulya Nugraha",
    "regionalManagerEmail": "esa.nugraha@familymartindonesia.com"
  },
  {
    "code": "0194",
    "name": "AHM PLANT 5 CIKARANG",
    "type": "Koperasi",
    "city": "Karawang",
    "address": "Kawasan Industri Indotaisei Sektor 2 Blok A1-A2-B-C. Kota Bukit Indah - Kalihurip, Cikampek - Karawang 41374",
    "lat": -6.43387,
    "lng": 107.43058,
    "latitude": -6.43387,
    "longitude": 107.43058,
    "email": "store.ahmplant5@familymartindonesia.com",
    "storePhone": "081113709915",
    "storeHead": "Kartika",
    "areaManager": "Rani Citra Dewi",
    "areaManagerEmail": "rani.dewi@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0195",
    "name": "CITRA LIVING APARTEMEN (KALIDE",
    "type": "Housing",
    "city": "Jakarta Barat",
    "address": "Apartemen Citra Living, Lantai Dasar Lobby Apartemen Citra Living - Citra 7 Extension Retail A unit 1 s/d 5. kalideres Jakarta Barat 11840",
    "lat": -6.14583,
    "lng": 106.70177,
    "latitude": -6.14583,
    "longitude": 106.70177,
    "email": "store.citraliving@familymartindonesia.com",
    "storePhone": "081196512455",
    "storeHead": "Arifin Nur Fauzy",
    "areaManager": "Iqbal Muflih",
    "areaManagerEmail": "iqbal.muflih@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0196",
    "name": "WEST VISTA (KOSAMBI)",
    "type": "Housing",
    "city": "Jakarta Barat",
    "address": "West Vista Apartemen Jl. Lingkar Luar No.08, Duri Kosambi Unit Shophouse T1 - 42 & C1- 43, Cengkareng Jakarta Barat 11730",
    "lat": -6.15783,
    "lng": 106.72674,
    "latitude": -6.15783,
    "longitude": 106.72674,
    "email": "store.westvista@familymartindonesia.com",
    "storePhone": "081113709921",
    "storeHead": "Eka Putri Y",
    "areaManager": "Muhamad Ismail",
    "areaManagerEmail": "muhamad.ismail@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0198",
    "name": "CIPUTRA WORLD 2 (SATRIO)",
    "type": "Housing",
    "city": "Jakarta Selatan",
    "address": "Orchard Tower Jl. Prof DR Satrio kav. 11 Unit GF - 01.02 on Ground Floor Karet Semanggi Setiabudi  Jakarta 12940",
    "lat": -6.22257,
    "lng": 106.81996,
    "latitude": -6.22257,
    "longitude": 106.81996,
    "email": "store.ciputraworld2@familymartindonesia.com",
    "storePhone": "081113309493",
    "storeHead": "Kiki Ramdhan Winata",
    "areaManager": "Ahid",
    "areaManagerEmail": "ahid@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0199",
    "name": "AHM PLANT 3 CIBITUNG",
    "type": "Koperasi",
    "city": "Bekasi",
    "address": "Jl. Kalimantan No.2 Kel. Danau Indah Kec. Cikarang Barat Bekasi - Jawa Barat 17530",
    "lat": -6.297063393610338,
    "lng": 107.10316299140443,
    "latitude": -6.297063393610338,
    "longitude": 107.10316299140443,
    "email": "store.ahmplant3@familymartindonesia.com",
    "storePhone": "081113709914",
    "storeHead": "Indah Lestari",
    "areaManager": "Rani Citra Dewi",
    "areaManagerEmail": "rani.dewi@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0200",
    "name": "RNI WASKITA (MT HARYONO)",
    "type": "Office",
    "city": "Jakarta Timur",
    "address": "Jl. Letjen M.T Haryono Kel. Kampung Melayu Kec. Jatinegara Jakarta Timur 13330",
    "lat": -6.2429,
    "lng": 106.86488,
    "latitude": -6.2429,
    "longitude": 106.86488,
    "email": "store.waskita@familymartindonesia.com",
    "storePhone": "081113709923",
    "storeHead": "Ika Nur Afifah",
    "areaManager": "Ikhwan Nurfalah",
    "areaManagerEmail": "ikhwan.nurfalah@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0202",
    "name": "PLAZA OLEOS (TB SIMATUPANG)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Jl. TB. Simatupang Kav. 53A, Lower Ground Floor - Unit A, Pasar Minggu Jakarta Selatan 12550",
    "lat": -6.29819,
    "lng": 106.82966,
    "latitude": -6.29819,
    "longitude": 106.82966,
    "email": "store.plazaoleos@familymartindonesia.com",
    "storePhone": "081112205674",
    "storeHead": "Vidha Ayuandini",
    "areaManager": "Ima Nur Aisyah",
    "areaManagerEmail": "ima.aisyah@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0203",
    "name": "PURI INDAH FINANCIAL TOWER",
    "type": "Office",
    "city": "Jakarta Barat",
    "address": "Puri Indah Financial Tower (PIFT), Jl. Puri Lingkar Dalam Blok T8, Lantai Dasar Unit No. 09,Kembangan Selatan Jakarta Barat 11610",
    "lat": -6.18839,
    "lng": 106.73657,
    "latitude": -6.18839,
    "longitude": 106.73657,
    "email": "store.purifinancial@familymartindonesia.com",
    "storePhone": "081113709913",
    "storeHead": "Shela Tri Astuti",
    "areaManager": "Muhamad Ismail",
    "areaManagerEmail": "muhamad.ismail@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0204",
    "name": "BROOKLYN (ALAM SUTRA)",
    "type": "Housing",
    "city": "Tangerang Selatan",
    "address": "Brooklyn Soho & Suites Jl. Raya Boulevard Alam Sutera, Shop Retail Arcade Tower A/RA-01 Serpong Utara, Tangerang Selatan Banten 15320",
    "lat": -6.23901,
    "lng": 106.65743,
    "latitude": -6.23901,
    "longitude": 106.65743,
    "email": "store.brooklyn@familymartindonesia.com",
    "storePhone": "081113309491",
    "storeHead": "I Gestiza Wahyuni",
    "areaManager": "Ahmad Subhan Maulana",
    "areaManagerEmail": "ahmad.maulana@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0205",
    "name": "MARRAKASH SQUARE PONDOK UNGU",
    "type": "Housing",
    "city": "Bekasi",
    "address": "Jl. Marrakash Square Blok B5 No. 5&6, Kelurahan Bahagia, Kecamatan Babelan, Bekasi 17610",
    "lat": -6.18117,
    "lng": 107.01214,
    "latitude": -6.18117,
    "longitude": 107.01214,
    "email": "store.pondokunggu@familymartindonesia.com",
    "storePhone": "081113709926",
    "storeHead": "Mukti Nur Amalia",
    "areaManager": "Muhamad Angkih Maulana",
    "areaManagerEmail": "muhamad.maulana@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0209",
    "name": "ICON BSD",
    "type": "Housing",
    "city": "Tangerang",
    "address": "Komplek The Icon BSD Rukan Horizon Broadway Blok M5/11 Cisauk, Tangerang – Banten 15345",
    "lat": -6.3144,
    "lng": 106.64697,
    "latitude": -6.3144,
    "longitude": 106.64697,
    "email": "store.iconbsd@familymartindonesia.com",
    "storePhone": "081197700050",
    "storeHead": "Jihan Putri Indras Swari",
    "areaManager": "Vindia Wulandari",
    "areaManagerEmail": "vindia.wulandari@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0210",
    "name": "GRAHA MR 21 (MENTENG)",
    "type": "Office",
    "city": "Jakarta Pusat",
    "address": "Jl. Menteng Raya No. 21 RT.1 / RW.10,Unit Suite 101 Jakarta Pusat",
    "lat": -6.18457,
    "lng": 106.83587,
    "latitude": -6.18457,
    "longitude": 106.83587,
    "email": "store.mr21@familymartindonesia.com",
    "storePhone": "081197700051",
    "storeHead": "Muhammad Abdul Rajab",
    "areaManager": "Rahmat Nopriansyah",
    "areaManagerEmail": "rahmat.nopriansyah@familymartindonesia.com",
    "regionalManager": "Ceacillia Rica Ekawati",
    "regionalManagerEmail": "cecillia.ekawati@familymartindonesia.com"
  },
  {
    "code": "0211",
    "name": "MALL GRAND INDONESIA",
    "type": "Mall",
    "city": "Jakarta Pusat",
    "address": "Grand Indonesia - West Mall Jl. M.H. Thamrin No.1, RT.1/RW.5, Kb. MeLevel 5th Floor, Shop Unit WM-5-IFC-43 Jakarta Pusat",
    "lat": -6.19508,
    "lng": 106.82053,
    "latitude": -6.19508,
    "longitude": 106.82053,
    "email": "store.grandindonesia@familymartindonesia.com",
    "storePhone": "081197700052",
    "storeHead": "Muhammad Ragil",
    "areaManager": "Lian Rush",
    "areaManagerEmail": "lian.rush@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0212",
    "name": "CIPINANG INDAH RAYA",
    "type": "Housing",
    "city": "Jakarta Timur",
    "address": "Jl. Cipinang Indah Raya II, Kel. Pondok Bambu Kec. Duren Sawit,Jakarta Timur",
    "lat": -6.23776,
    "lng": 106.89283,
    "latitude": -6.23776,
    "longitude": 106.89283,
    "email": "store.cipinangindah@familymartindonesia.com",
    "storePhone": "081197704027",
    "storeHead": "Vina Shalsabila",
    "areaManager": "Febri Yanti Samsiari",
    "areaManagerEmail": "febri.samsiari@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0214",
    "name": "PERMATA HIJAU SUITES APARTEMEN",
    "type": "Housing",
    "city": "Jakarta Selatan",
    "address": "Jl. Raya Kebayoran Lama no. 55 Rt/Rw : 008/011, Kel.Grogol Utara, Kec. Kebayoran Lama, Jakarta Selatan 12210",
    "lat": -6.212194832904392,
    "lng": 106.78398758140443,
    "latitude": -6.212194832904392,
    "longitude": 106.78398758140443,
    "email": "store.permatahijau@familymartindonesia.com",
    "storePhone": "081197704029",
    "storeHead": "Putriana Syarani",
    "areaManager": "Abdul Khair",
    "areaManagerEmail": "abdul.khair@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0217",
    "name": "THE CITY TOWER (THAMRIN)",
    "type": "Office",
    "city": "Jakarta Pusat",
    "address": "The City Tower ,Jl. M.H. Thamrin No.81, RT.1/RW.6 ,Lantai Basement 02 ,Menteng ,JAKARTA PUSAT",
    "lat": -6.19907,
    "lng": 106.82363,
    "latitude": -6.19907,
    "longitude": 106.82363,
    "email": "store.citytower@familymartindonesia.com",
    "storePhone": "081112520322",
    "storeHead": "Dita Elmia",
    "areaManager": "Rahmat Nopriansyah",
    "areaManagerEmail": "rahmat.nopriansyah@familymartindonesia.com",
    "regionalManager": "Ceacillia Rica Ekawati",
    "regionalManagerEmail": "cecillia.ekawati@familymartindonesia.com"
  },
  {
    "code": "0221",
    "name": "BLORA",
    "type": "CVS",
    "city": "Jakarta Pusat",
    "address": "Jl. Blora 38 Menteng, Unit Lantai Dasar, Menteng, 10310, Jakarta Pusat",
    "lat": -6.20209,
    "lng": 106.82341,
    "latitude": -6.20209,
    "longitude": 106.82341,
    "email": "store.blora@familymartindonesia.com",
    "storePhone": "081113309480",
    "storeHead": "Awalina",
    "areaManager": "Rahmat Nopriansyah",
    "areaManagerEmail": "rahmat.nopriansyah@familymartindonesia.com",
    "regionalManager": "Ceacillia Rica Ekawati",
    "regionalManagerEmail": "cecillia.ekawati@familymartindonesia.com"
  },
  {
    "code": "0222",
    "name": "HOTEL CITRADREAM BINTARO",
    "type": "Hotel/ Rumah Sakit",
    "city": "Tangerang Selatan",
    "address": "Hotel Citradream Bintaro, Jalan Bintaro Utama III Sektor 3A, Pondok Karya, Unit Lantai 1, Pondok Aren, 15225, Tangerang Selatan",
    "lat": -6.27166,
    "lng": 106.74099,
    "latitude": -6.27166,
    "longitude": 106.74099,
    "email": "store.citradream@familymartindonesia.com",
    "storePhone": "081113309481",
    "storeHead": "Puspita Sari",
    "areaManager": "Alvi Naldi",
    "areaManagerEmail": "alvi.naldi@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0223",
    "name": "FOODTRUCK 1",
    "type": "Food Truck",
    "city": "Jakarta Selatan",
    "address": "Graha FamilyMart Lantai 3A & 5 Jl. Setiabudi Selatan Kav. 10, 12920, Jakarta Selatan",
    "lat": -6.212826236,
    "lng": 106.8287139,
    "latitude": -6.212826236,
    "longitude": 106.8287139,
    "email": "store.foodtruck1@familymartindonesia.com",
    "storePhone": "081113307400",
    "storeHead": "",
    "areaManager": "Rahmat Widodo",
    "areaManagerEmail": "rahmat.widodo@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0224",
    "name": "BIAK",
    "type": "Housing",
    "city": "Jakarta Pusat",
    "address": "Jl. Biak No. 52, Cideng, Gambir, Jakarta Pusat",
    "lat": -6.16747,
    "lng": 106.8083,
    "latitude": -6.16747,
    "longitude": 106.8083,
    "email": "store.biak@familymartindonesia.com",
    "storePhone": "081113307401",
    "storeHead": "Tiara Amanda",
    "areaManager": "Arha Charisma Susila",
    "areaManagerEmail": "arha.susila@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0226",
    "name": "NERINE GREEN PRAMUKA (CEMPAKA",
    "type": "Housing",
    "city": "Jakarta Pusat",
    "address": "Ruko Tower Nerine Green Pramuka City, No.12, Jl. Jendral Ahmad Yani Kav. 49, Lantai Dasar dan Lantai 1, Cempaka Putih, 10570, Jakarta Pusat",
    "lat": -6.18876,
    "lng": 106.87354,
    "latitude": -6.18876,
    "longitude": 106.87354,
    "email": "store.greenpramukanerine@familymartindonesia.com",
    "storePhone": "081113309486",
    "storeHead": "Muhammad Bardan Syaifulloh",
    "areaManager": "Reza Fitriadi",
    "areaManagerEmail": "reza.fitriadi@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0227",
    "name": "JATIWARINGIN",
    "type": "Housing",
    "city": "Jakarta Timur",
    "address": "Jalan Jatiwaringin Raya No. A3 RT 008 / RW 07, Kelurahan Cipinang Melayu, Makasar, 13620, Jakarta Timur",
    "lat": -6.24958,
    "lng": 106.90895,
    "latitude": -6.24958,
    "longitude": 106.90895,
    "email": "store.jatiwaringin@familymartindonesia.com",
    "storePhone": "081113309487",
    "storeHead": "Arif Fadilah Rifai",
    "areaManager": "Reinaldi",
    "areaManagerEmail": "reinaldi@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0231",
    "name": "SUDIRMAN TOWER CONDOMINIUM",
    "type": "Housing",
    "city": "Jakarta Selatan",
    "address": "Jl.garsiun dalam rt 05 / rw 04 karet semanggi, kec setiabudi, jaksel",
    "lat": -6.21992,
    "lng": 106.81601,
    "latitude": -6.21992,
    "longitude": 106.81601,
    "email": "Store.sudirmantower@familymartindonesia.com",
    "storePhone": "081113307404",
    "storeHead": "Septian Adi Permana",
    "areaManager": "Ahid",
    "areaManagerEmail": "ahid@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0233",
    "name": "HARAPAN INDAH",
    "type": "CVS",
    "city": "Bekasi",
    "address": "Harapan Indah, Blok B8 No. 45-46, Medan Satria, 17131, Bekasi",
    "lat": -6.18647,
    "lng": 106.98066,
    "latitude": -6.18647,
    "longitude": 106.98066,
    "email": "store.harapanindah@familymartindonesia.com",
    "storePhone": "081113901395",
    "storeHead": "Surya Laksana",
    "areaManager": "Muhamad Angkih Maulana",
    "areaManagerEmail": "muhamad.maulana@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0235",
    "name": "BALAP SEPEDA",
    "type": "Housing",
    "city": "Jakarta Timur",
    "address": "Gedung OBE (Lois Jeans), Jl. Balap Sepeda No. 6B Rawamangun, Pulo Gadung, 13220, Jakarta Timur",
    "lat": -6.19154,
    "lng": 106.89138,
    "latitude": -6.19154,
    "longitude": 106.89138,
    "email": "store.velodrome@familymartindonesia.com",
    "storePhone": "081113901397",
    "storeHead": "Nisa Bela",
    "areaManager": "Reza Fitriadi",
    "areaManagerEmail": "reza.fitriadi@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0236",
    "name": "SUNTER RAYA",
    "type": "Housing",
    "city": "Jakarta Utara",
    "address": "Jalan Danau Sunter Utara Blok B 36A No. 19 Tanjung Priok, 14350, Jakarta Utara",
    "lat": -6.13944,
    "lng": 106.86188,
    "latitude": -6.13944,
    "longitude": 106.86188,
    "email": "store.sunterraya@familymartindonesia.com",
    "storePhone": "081113901398",
    "storeHead": "Alfat Arazi",
    "areaManager": "Rahmat Widodo",
    "areaManagerEmail": "rahmat.widodo@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0240",
    "name": "AHM PLANT 2 SUNTER",
    "type": "Koperasi",
    "city": "Jakarta Utara",
    "address": "Jalan Raya Pegangsaan 2 Km 2.2, Kelapa Gading, 14250, Jakarta Utara",
    "lat": -6.158982922232967,
    "lng": 106.91794950226966,
    "latitude": -6.158982922232967,
    "longitude": 106.91794950226966,
    "email": "store.ahmplant2@familymartindonesia.com",
    "storePhone": "081113901402",
    "storeHead": "Nadillah Putri",
    "areaManager": "Ardianto Prayogo",
    "areaManagerEmail": "ardianto.prayogo@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0241",
    "name": "AHM PLANT 3A CIBITUNG",
    "type": "Koperasi",
    "city": "Bekasi",
    "address": "Kawasan Industri MM2100 Jl. Raya Kalimantan Blok AA-1, Cikarang Barat, 17530, Bekasi",
    "lat": -6.29623472144309,
    "lng": 107.10122690674666,
    "latitude": -6.29623472144309,
    "longitude": 107.10122690674666,
    "email": "store.ahmplant3a@familymartindonesia.com",
    "storePhone": "081113901403",
    "storeHead": "Siti Sumiyati",
    "areaManager": "Rani Citra Dewi",
    "areaManagerEmail": "rani.dewi@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0242",
    "name": "AHM PLANT 4 CIKARANG",
    "type": "Koperasi",
    "city": "Karawang",
    "address": "Kawasan Industri Indotaise sektor 2 Blok A1, A2 & C, Jl. Bukit Indah Raya, Kalihurip, Kec. Cikampek, Karawang, Jawa Barat 41373",
    "lat": -6.43624,
    "lng": 107.43096,
    "latitude": -6.43624,
    "longitude": 107.43096,
    "email": "store.ahmplant4@familymartindonesia.com",
    "storePhone": "081113901405",
    "storeHead": "Ismail H Muksodi",
    "areaManager": "Rani Citra Dewi",
    "areaManagerEmail": "rani.dewi@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0246",
    "name": "REVENUE TOWER (SCBD)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Jl. Jendral Sudirman Kav. 52-53, Lot 13, Unit Basement 2 Kebayoran Baru, 12190, Jakarta Selatan",
    "lat": -6.22844,
    "lng": 106.80494,
    "latitude": -6.22844,
    "longitude": 106.80494,
    "email": "store.revenue@familymartindonesia.com",
    "storePhone": "081196111412",
    "storeHead": "Fera Nurfadilah",
    "areaManager": "Ardianto Prayogo",
    "areaManagerEmail": "ardianto.prayogo@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0247",
    "name": "SCIENTIA RESIDENCE",
    "type": "Housing",
    "city": "Tangerang",
    "address": "Scientia Residence Tower, Jl. Boulevard Raya Gading Serpong No.16, Ruko Scientia RSR 008 dan 009, Serpong, 15810, Tangerang",
    "lat": -6.25555,
    "lng": 106.61294,
    "latitude": -6.25555,
    "longitude": 106.61294,
    "email": "store.scientia@familymartindonesia.com",
    "storePhone": "081196111414",
    "storeHead": "Muhammad Maulana Ashari",
    "areaManager": "Vindia Wulandari",
    "areaManagerEmail": "vindia.wulandari@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0248",
    "name": "SAYAP MAS UTAMA",
    "type": "Office",
    "city": "Jakarta Timur",
    "address": "PT Sayap Mas Utama (SMU2)Jalan Tipar Cakung Kav. F5-7, Lobby Utama Cakung 13910 Jakarta Timur",
    "lat": -6.16966,
    "lng": 106.92949,
    "latitude": -6.16966,
    "longitude": 106.92949,
    "email": "store.sayapmas@familymartindonesia.com",
    "storePhone": "081113902956",
    "storeHead": "Fitria Ramadhani",
    "areaManager": "Abdul Wahed",
    "areaManagerEmail": "abdul.wahed@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0249",
    "name": "INTILAND TOWER (SUDIRMAN)",
    "type": "Office",
    "city": "Jakarta Pusat",
    "address": "Gedung Intiland Tower, Jalan Jend. Sudirman No.32 Lower Ground, Tanah Abang 10220, Jakarta Pusat",
    "lat": -6.21504,
    "lng": 106.81679,
    "latitude": -6.21504,
    "longitude": 106.81679,
    "email": "store.intilandtower@familymartindonesia.com",
    "storePhone": "081119015593",
    "storeHead": "Sevag Diel Hulu",
    "areaManager": "Demas Ramanda",
    "areaManagerEmail": "demas.ramanda@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0250",
    "name": "AHM PART CENTER CIKARANG",
    "type": "Koperasi",
    "city": "Karawang",
    "address": "Kamojing, Kec. Cikampek, Kab. Karawang,  Kawasan Industri Bukit Indah City, Karawang, 41373, Karawang.",
    "lat": -6.4381,
    "lng": 107.43073,
    "latitude": -6.4381,
    "longitude": 107.43073,
    "email": "store.ahmpartcenter@familymartindonesia.com",
    "storePhone": "081119015592",
    "storeHead": "Armanto",
    "areaManager": "Rani Citra Dewi",
    "areaManagerEmail": "rani.dewi@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0255",
    "name": "MENARA PALMA (KUNINGAN )",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Menara Palma Lt. B1 Jl. HR Rasuna Said Kav. VI No.9, Kuningan Timur, Setiabudi, Jakarta Selatan",
    "lat": -6.227,
    "lng": 106.83356,
    "latitude": -6.227,
    "longitude": 106.83356,
    "email": "store.menarapalma@familymartindonesia.com",
    "storePhone": "081119055561",
    "storeHead": "Haryadi",
    "areaManager": "Mohhamad Sofyan",
    "areaManagerEmail": "mohhamad.sofyan@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0256",
    "name": "PELINDO TOWER (TJ PRIOK)",
    "type": "Office",
    "city": "Jakarta Utara",
    "address": "Maritime Tower, Unit GF-10. Jl Yos Sudarso No.9 Kec. Koja, Jakarta Utara, 14230",
    "lat": -6.12112,
    "lng": 106.89398,
    "latitude": -6.12112,
    "longitude": 106.89398,
    "email": "store.maritime@familymartindonesia.com",
    "storePhone": "081119146101",
    "storeHead": "Anggun Kurnia",
    "areaManager": "Retno Hayuning Tias",
    "areaManagerEmail": "retno.tias@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0257",
    "name": "GRAND GALAXY",
    "type": "Housing",
    "city": "Bekasi",
    "address": "Grand Galaxy City, Jl. Grand Galaxy Boulevard, Ruko no. 598 & 590, RT.002/RW.019, Jakasetia, Kec. Bekasi Selatan, Kota Bekasi, Jawa barat 17147",
    "lat": -6.26968,
    "lng": 106.97152,
    "latitude": -6.26968,
    "longitude": 106.97152,
    "email": "store.grandgalaxy@familymartindonesia.com",
    "storePhone": "081113901399",
    "storeHead": "Mahmudah Lutfiah",
    "areaManager": "Rheza Fakhrian Sampurno",
    "areaManagerEmail": "rheza.sampurno@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0258",
    "name": "RAWA BELONG",
    "type": "CVS",
    "city": "Jakarta Barat",
    "address": "Jl. Rawa Belong no.1 RT/RW 04/06, Kel. Sukabumi Utara, Kec. Kebon Jeruk, Jakarta Barat 11540",
    "lat": -6.20247,
    "lng": 106.78266,
    "latitude": -6.20247,
    "longitude": 106.78266,
    "email": "store.rawabelong@familymartindonesia.com",
    "storePhone": "081197301699",
    "storeHead": "Robiatul Adawiyah",
    "areaManager": "Abdul Khair",
    "areaManagerEmail": "abdul.khair@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0259",
    "name": "BOTANICA (PONDOK INDAH)",
    "type": "Housing",
    "city": "Jakarta Selatan",
    "address": "Botanica Apartment, Unit Kios LG Jl. Sultan Iskandar Muda No. 8, Gandaria, Kebayoran Lama, Jakarta Selatan",
    "lat": -6.23292,
    "lng": 106.78949,
    "latitude": -6.23292,
    "longitude": 106.78949,
    "email": "store.botanica@familymartindonesia.com",
    "storePhone": "081113901401",
    "storeHead": "Melia Zira Febriyani",
    "areaManager": "Ima Nur Aisyah",
    "areaManagerEmail": "ima.aisyah@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0260",
    "name": "RDTX PLACE (SATRIO)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Jl. Prof. Dr. Satrio No. 3, Karet Kuningan Kec. Setiabudi Jakarta Selatan Jakarta Selatan 12940",
    "lat": -6.22326,
    "lng": 106.82163,
    "latitude": -6.22326,
    "longitude": 106.82163,
    "email": "store.rdtxplace@familymartindonesia.com",
    "storePhone": "081196512456",
    "storeHead": "Asyla Dwi Maulidina",
    "areaManager": "Ahid",
    "areaManagerEmail": "ahid@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0261",
    "name": "KARAWACI",
    "type": "CVS",
    "city": "Tangerang",
    "address": "Ruko Taman Ubud Karawaci Jln. Taman Permata Blok B16 No. 11. RT 006/ RW 021 Binong,  Curuq, Tangerang",
    "lat": -6.23054,
    "lng": 106.58801,
    "latitude": -6.23054,
    "longitude": 106.58801,
    "email": "store.karawaci@familymartindonesia.com",
    "storePhone": "081119181285",
    "storeHead": "Intan Meylani Saputri",
    "areaManager": "Muhammad Arif Ikhsandi",
    "areaManagerEmail": "muhammad.ikhsandi@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0262",
    "name": "CEMPAKA PUTIH TENGAH",
    "type": "Housing",
    "city": "Jakarta Pusat",
    "address": "Jl. Cempaka Putih Tengah I No. 3 Ruko B&C, RT. 009/007, Cempaka Putih Timur, Kec. Cempaka Putih Jakarta Pusat 10510",
    "lat": -6.16992,
    "lng": 106.87116,
    "latitude": -6.16992,
    "longitude": 106.87116,
    "email": "store.cempakaputih@familymartindonesia.com",
    "storePhone": "081119114012",
    "storeHead": "Anissa Lianto",
    "areaManager": "Reza Fitriadi",
    "areaManagerEmail": "reza.fitriadi@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0263",
    "name": "GEDUNG JAYA (THAMRIN)",
    "type": "Office",
    "city": "Jakarta Pusat",
    "address": "Jl. M.H. Thamrin No.12, RT.2/RW.1,Kb. Sirih, Kec. Menteng, Jakarta Pusat 10340",
    "lat": -6.18641,
    "lng": 106.8228,
    "latitude": -6.18641,
    "longitude": 106.8228,
    "email": "store.gedungjaya@familymartindonesia.com",
    "storePhone": "081119184423",
    "storeHead": "Muhammad Zia Alhaq",
    "areaManager": "Rahmat Nopriansyah",
    "areaManagerEmail": "rahmat.nopriansyah@familymartindonesia.com",
    "regionalManager": "Ceacillia Rica Ekawati",
    "regionalManagerEmail": "cecillia.ekawati@familymartindonesia.com"
  },
  {
    "code": "0265",
    "name": "MALL BASSURA CITY",
    "type": "Housing",
    "city": "Jakarta Timur",
    "address": "Ruko Mal Bassura No. RK/05 (samping Mixue) Mall Bassura City, Jl. Jend. Basuki Rahmat, Kel. Cipinang Besar Selatan, Kec. Jatinegara Jaktim 13410",
    "lat": -6.223296310938672,
    "lng": 106.87857307426493,
    "latitude": -6.223296310938672,
    "longitude": 106.87857307426493,
    "email": "store.bassura2@familymartindonesia.com",
    "storePhone": "081119167359",
    "storeHead": "Bambang Prasetiyo Utomo",
    "areaManager": "Febri Yanti Samsiari",
    "areaManagerEmail": "febri.samsiari@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0266",
    "name": "POM BENSIN CIRENDEU",
    "type": "Container",
    "city": "Tangerang Selatan",
    "address": "Jl. Raya Cirendeu No.52, Pisangan, Kec. Ciputat Tim, Kota Tangerang Selatan, Banten 15419",
    "lat": -6.31777,
    "lng": 106.76903,
    "latitude": -6.31777,
    "longitude": 106.76903,
    "email": "store.cirendeu@familymartindonesia.com",
    "storePhone": "081119165732",
    "storeHead": "Dimas Saputra",
    "areaManager": "Poltak Boy Martins Ramayanto Siburian",
    "areaManagerEmail": "poltak.siburian@familymartindonesia.com",
    "regionalManager": "Muhammad Esa Mulya Nugraha",
    "regionalManagerEmail": "esa.nugraha@familymartindonesia.com"
  },
  {
    "code": "0267",
    "name": "PACIFIC CENTURY PLACE (SUDIRMA",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Pacific Century Place, Lantai Basement, Unit no. B1-2, B1-3 & B1-4, SCBD Lot.10, Jl. Jenderal Sudirman No.52-53, RT.5/RW.3, Senayan, Kec. Kebayoran Baru, Jakarta Selatan 12190",
    "lat": -6.22724,
    "lng": 106.8085,
    "latitude": -6.22724,
    "longitude": 106.8085,
    "email": "store.pcp@familymartindonesia.com",
    "storePhone": "081119191729",
    "storeHead": "Riyan Apriyadi",
    "areaManager": "Ardianto Prayogo",
    "areaManagerEmail": "ardianto.prayogo@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0268",
    "name": "TAMAN PURING",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Kyai Maja No. 43, Kel. Gunung, Kec. Kebayoran Baru, Jakarta Selatan, 12120",
    "lat": -6.241118046,
    "lng": 106.7896664,
    "latitude": -6.241118046,
    "longitude": 106.7896664,
    "email": "store.tamanpuring@familymartindonesia.com",
    "storePhone": "081119170302",
    "storeHead": "Lasita Dwi Astuti",
    "areaManager": "Poltak Boy Martins Ramayanto Siburian",
    "areaManagerEmail": "poltak.siburian@familymartindonesia.com",
    "regionalManager": "Muhammad Esa Mulya Nugraha",
    "regionalManagerEmail": "esa.nugraha@familymartindonesia.com"
  },
  {
    "code": "0269",
    "name": "GREEN LAKE",
    "type": "FamiSuper",
    "city": "Tangerang",
    "address": "\"Rukan New Castle Blok  A No. 12,15,16   Jl. Green Lake City Boulevard Kec. Cipondoh,  Kota Tangerang 15147\"",
    "lat": -6.18402,
    "lng": 106.7091,
    "latitude": -6.18402,
    "longitude": 106.7091,
    "email": "store.greenlake@familymartindonesia.com",
    "storePhone": "081119180603",
    "storeHead": "Rifki Hafidz Rayyana",
    "areaManager": "Satrio Handoyo",
    "areaManagerEmail": "satrio.handoyo@familymartindonesia.com",
    "regionalManager": "Sariyo, SS",
    "regionalManagerEmail": "sariyo@familymartindonesia.com"
  },
  {
    "code": "0270",
    "name": "STASIUN MANGGARAI",
    "type": "Public Area",
    "city": "Jakarta Selatan",
    "address": "Jl. Manggarai Utara, RW. 1, Manggarai, Kec. Tebet, Kota Jakarta Selatan, Jakarta Pusat, Jakarta, DKI Jakarta, 12850",
    "lat": -6.209913183589791,
    "lng": 106.85028814907557,
    "latitude": -6.209913183589791,
    "longitude": 106.85028814907557,
    "email": "store.stmanggarai@familymartindonesia.com",
    "storePhone": "081119174511",
    "storeHead": "Reza Firdaus",
    "areaManager": "Taufiq Qurohman",
    "areaManagerEmail": "taufiq.qurohman@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0271",
    "name": "CHUBB SQUARE (THAMRIN)",
    "type": "Office",
    "city": "Jakarta Pusat",
    "address": "Chubb Square Lantai B1 unit F1, Jl. MH Thamrin No. 8-9,  Jakarta Pusat.",
    "lat": -6.199114077,
    "lng": 106.8222594,
    "latitude": -6.199114077,
    "longitude": 106.8222594,
    "email": "store.chubb@familymartindonesia.com",
    "storePhone": "081119181286",
    "storeHead": "Nurul Alfiani",
    "areaManager": "Lian Rush",
    "areaManagerEmail": "lian.rush@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0273",
    "name": "SETIABUDI",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Setiabudi II No. 1, RT.001 RW. 006, Kelurahan Setiabudi, Kecamatan Setiabudi, Jakarta Selatan",
    "lat": -6.2093,
    "lng": 106.82506,
    "latitude": -6.2093,
    "longitude": 106.82506,
    "email": "store.setiabudi@familymartindonesia.com",
    "storePhone": "081119089427",
    "storeHead": "Ratu Langi",
    "areaManager": "Lian Rush",
    "areaManagerEmail": "lian.rush@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0274",
    "name": "PAMULANG",
    "type": "Housing",
    "city": "Tangerang Selatan",
    "address": "Jl Siliwangi No. 34 RT 004 /RW 002, Kelurahan Benda Baru,  Kecamatan Pamulang, Tangerang Selatan",
    "lat": -6.3442,
    "lng": 106.71971,
    "latitude": -6.3442,
    "longitude": 106.71971,
    "email": "store.pamulang@familymartindonesia.com",
    "storePhone": "081119921630",
    "storeHead": "Dede Holilulloh",
    "areaManager": "Rozi Maiza Putra",
    "areaManagerEmail": "rozi.putra@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0275",
    "name": "SUDIRMAN BOGOR",
    "type": "CVS",
    "city": "Bogor",
    "address": "Jl. Jendral Sudirman No. 22, Kel. Sempur, Kec. Bogor Tengah, Bogor",
    "lat": -6.58779,
    "lng": 106.79696,
    "latitude": -6.58779,
    "longitude": 106.79696,
    "email": "store.sudirmanbogor@familymartindonesia.com",
    "storePhone": "081119071587",
    "storeHead": "Fikri Taqiyuddin",
    "areaManager": "Yudi Lesmana",
    "areaManagerEmail": "yudi.lesmana@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0276",
    "name": "SINARMAS PLAZA (THAMRIN)",
    "type": "Office",
    "city": "Jakarta Pusat",
    "address": "Sinarmas Land Menara 2, Lantai LG, Jl. M.H. Thamrin No.51, Rt.9/Rw.4, Gondangdia, Kec. Menteng, Jakarta Pusat, 10350",
    "lat": -6.18973,
    "lng": 106.82385,
    "latitude": -6.18973,
    "longitude": 106.82385,
    "email": "store.sinarmasthamrin@familymartindonesia.com",
    "storePhone": "081119191730",
    "storeHead": "Abdul Goni",
    "areaManager": "Rahmat Nopriansyah",
    "areaManagerEmail": "rahmat.nopriansyah@familymartindonesia.com",
    "regionalManager": "Ceacillia Rica Ekawati",
    "regionalManagerEmail": "cecillia.ekawati@familymartindonesia.com"
  },
  {
    "code": "0277",
    "name": "HOTEL EMPORIUM PECENONGAN",
    "type": "Hotel/ Rumah Sakit",
    "city": "Jakarta Pusat",
    "address": "Jl. Batu Tulis X 4-A, Rt/Rw : 002/03, Kel/Kec : Kebon Kelapa/Gambir, Kota Jakarta Pusat, Jakarta, DKI Jakarta, 10120",
    "lat": -6.1650664,
    "lng": 106.8260334,
    "latitude": -6.1650664,
    "longitude": 106.8260334,
    "email": "store.emporium@familymartindonesia.com",
    "storePhone": "081119187498",
    "storeHead": "Maulida Miftahul Jannah",
    "areaManager": "Arha Charisma Susila",
    "areaManagerEmail": "arha.susila@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0278",
    "name": "SEMERU BOGOR",
    "type": "CVS",
    "city": "Bogor",
    "address": "Jl. Dr. Sumeru No. 54, Kel. Menteng, Kec. Bogor Barat, Bogor",
    "lat": -6.58828,
    "lng": 106.785,
    "latitude": -6.58828,
    "longitude": 106.785,
    "email": "store.semerubogor@familymartindonesia.com",
    "storePhone": "081119071586",
    "storeHead": "Muhamad Rizky",
    "areaManager": "Perdiyansah",
    "areaManagerEmail": "perdiyansah@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0280",
    "name": "PAKUBUWONO SPRING APARTEMEN",
    "type": "Housing",
    "city": "Jakarta Selatan",
    "address": "Apartment Pakubuwono Spring, basement 2 - Tower Applewood, Jl. Teuku Nyak Arief No.9, RT.6/RW.2, Kel. Grogol Selatan, Kec. Kebayoran Lama, Jakarta Selatan 12220",
    "lat": -6.23406,
    "lng": 106.78645,
    "latitude": -6.23406,
    "longitude": 106.78645,
    "email": "store.pakubowospring@familymartindonesia.com",
    "storePhone": "081119071585",
    "storeHead": "Adam Maulana",
    "areaManager": "Ima Nur Aisyah",
    "areaManagerEmail": "ima.aisyah@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0281",
    "name": "STASIUN BOGOR",
    "type": "Public Area",
    "city": "Bogor",
    "address": "Jl. Nyi Raja Permas No. 3, RT. 04/RW. 06, Cibogor, Kecamatan Bogor Tengah, Kota Bogor, Bogor, Jawa Barat 16124",
    "lat": -6.595049134225158,
    "lng": 106.79039624645118,
    "latitude": -6.595049134225158,
    "longitude": 106.79039624645118,
    "email": "store.stbogor@familymartindonesia.com",
    "storePhone": "081119069741",
    "storeHead": "Rio Agustian",
    "areaManager": "Perdiyansah",
    "areaManagerEmail": "perdiyansah@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0282",
    "name": "STASIUN GONDANGDIA",
    "type": "Public Area",
    "city": "Jakarta Pusat",
    "address": "St. Gondangdia Pintu Selatan, Kebon Sirih, Kecamatan Menteng, Jakarta pusat 10340",
    "lat": -6.186225264,
    "lng": 106.8327163,
    "latitude": -6.186225264,
    "longitude": 106.8327163,
    "email": "store.stgondangdia@familymartindonesia.com",
    "storePhone": "081119071585",
    "storeHead": "Ahmad Baihaqi",
    "areaManager": "Rahmat Nopriansyah",
    "areaManagerEmail": "rahmat.nopriansyah@familymartindonesia.com",
    "regionalManager": "Ceacillia Rica Ekawati",
    "regionalManagerEmail": "cecillia.ekawati@familymartindonesia.com"
  },
  {
    "code": "0284",
    "name": "RAJAWALI PLACE (KUNINGAN)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Rajawali Place, RT.5/RW.1, Kuningan, Setia Budi, Setiabudi, South Jakarta City, Jakarta 12910",
    "lat": -6.2055,
    "lng": 106.8278,
    "latitude": -6.2055,
    "longitude": 106.8278,
    "email": "store.rajawaliplace@familymartindonesia.com",
    "storePhone": "081119207373",
    "storeHead": "Nur Fajriah Muzawaddah",
    "areaManager": "Doni Ris Rinandar",
    "areaManagerEmail": "doni.rinandar@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0285",
    "name": "CHANDRA ASRI 2 CILEGON",
    "type": "Koperasi",
    "city": "Cilegon",
    "address": "PT.  Chandra Asri Petrochemical, Tbk Jl.  Brigadir Jendral Katamso No. 40  Cilegon",
    "lat": -6.03548,
    "lng": 105.93722,
    "latitude": -6.03548,
    "longitude": 105.93722,
    "email": "store.chandraasri2@familymartindonesia.com",
    "storePhone": "081119091740",
    "storeHead": "Isti Rahmawati",
    "areaManager": "Hikmatullah",
    "areaManagerEmail": "hikmatullah@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0286",
    "name": "STASIUN KOTA",
    "type": "Public Area",
    "city": "Jakarta Barat",
    "address": "Stasiun Kota, Jl. Lada, Pinangsia, Kecamatan Taman Sari, Jakarta Barat 11110",
    "lat": -6.13757,
    "lng": 106.81463,
    "latitude": -6.13757,
    "longitude": 106.81463,
    "email": "store.stkota@familymartindonesia.com",
    "storePhone": "081119094535",
    "storeHead": "Zulfa Trihandayani",
    "areaManager": "Arha Charisma Susila",
    "areaManagerEmail": "arha.susila@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0288",
    "name": "PADJAJARAN BOGOR",
    "type": "Housing",
    "city": "Bogor",
    "address": "Jl. Raya Pajajaran No. 11, Kel. Babakan, Kec. Bogor Tengah, Bogor",
    "lat": -6.59049,
    "lng": 106.80471,
    "latitude": -6.59049,
    "longitude": 106.80471,
    "email": "store.pajajaranbogor@familymartindonesia.com",
    "storePhone": "081119220435",
    "storeHead": "Nurva Nurvalah",
    "areaManager": "Yudi Lesmana",
    "areaManagerEmail": "yudi.lesmana@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0289",
    "name": "TANGCITY (TANGERANG)",
    "type": "CVS",
    "city": "Tangerang",
    "address": "Ruko Premium Office Tang City Blok H No.16 Jl. Jend.Sudirman No. 1 Kel. Babakan,  Kec. Cikokol, Tangerang 15118",
    "lat": -6.19489,
    "lng": 106.633,
    "latitude": -6.19489,
    "longitude": 106.633,
    "email": "store.tangerangcity@familymartindonesia.com",
    "storePhone": "081119220436",
    "storeHead": "Habibah Salsabila",
    "areaManager": "Ahmad Subhan Maulana",
    "areaManagerEmail": "ahmad.maulana@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0290",
    "name": "TRINITY (KUNINGAN)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Trinity Tower, Lantai 3 (area retail & foodcourt), Jl. H. R. Rasuna Said No. 6 RT. 2/RW. 5, Karet Kuningan, Setiabudi, Jakarta Selatan 12940",
    "lat": -6.22504,
    "lng": 106.83353,
    "latitude": -6.22504,
    "longitude": 106.83353,
    "email": "store.trinity@familymartindonesia.com",
    "storePhone": "081119222334",
    "storeHead": "Rosmiyati",
    "areaManager": "Doni Ris Rinandar",
    "areaManagerEmail": "doni.rinandar@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0291",
    "name": "POM BENSIN MARGONDA RAYA",
    "type": "CVS",
    "city": "Depok",
    "address": "POM Pertamina 34.16402 Jl. Margonda no. 328, Kemirimuka,  Beji, Depok",
    "lat": -6.37479,
    "lng": 106.83213,
    "latitude": -6.37479,
    "longitude": 106.83213,
    "email": "store.pommargonda@familymartindonesia.com",
    "storePhone": "081119224872",
    "storeHead": "Mugi Pagiana",
    "areaManager": "David Nurrahman",
    "areaManagerEmail": "david.nurrahman@familymartindonesia.com",
    "regionalManager": "Ceacillia Rica Ekawati",
    "regionalManagerEmail": "cecillia.ekawati@familymartindonesia.com"
  },
  {
    "code": "0292",
    "name": "GREEN VILLE",
    "type": "Housing",
    "city": "Jakarta Barat",
    "address": "Komplek Green Ville Blok BK No. 3A-3B , RT/RW : 009/014, Duri Kepa, Kebon Jeruk, Jakarta Barat",
    "lat": -6.16933,
    "lng": 106.7737,
    "latitude": -6.16933,
    "longitude": 106.7737,
    "email": "store.greenville@familymartindonesia.com",
    "storePhone": "081119230762",
    "storeHead": "Aisyiyah Zahra",
    "areaManager": "Muhammad Fadil",
    "areaManagerEmail": "muhammad.fadil@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0293",
    "name": "MORI TOWER (SUDIRMAN)",
    "type": "Office",
    "city": "Jakarta Pusat",
    "address": "Jakarta Mori Tower, Lantai 13, Jl. Jenderal Sudirman Kav. 40-41, Jakarta 10210",
    "lat": -6.21648,
    "lng": 106.81566,
    "latitude": -6.21648,
    "longitude": 106.81566,
    "email": "store.moritower@familymartindonesia.com",
    "storePhone": "081119903431",
    "storeHead": "Miti Andriyani",
    "areaManager": "Demas Ramanda",
    "areaManagerEmail": "demas.ramanda@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0294",
    "name": "CITRA 6",
    "type": "Housing",
    "city": "Jakarta Barat",
    "address": "Komp. Perum Citra 6, Blok J5A No.15. Kelurahan Tegal Alur, Kecamatan Kalideres, Jakarta Barat",
    "lat": -6.12573,
    "lng": 106.71191,
    "latitude": -6.12573,
    "longitude": 106.71191,
    "email": "store.citra6@familymartindonesia.com",
    "storePhone": "081119222335",
    "storeHead": "Ferdian Maulana Ibrahim",
    "areaManager": "Iqbal Muflih",
    "areaManagerEmail": "iqbal.muflih@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0296",
    "name": "BALAI PUSTAKA (PULOGADUNG)",
    "type": "CVS",
    "city": "Jakarta Timur",
    "address": "Jl. Balai Pustaka Timur No.2 RT.1/RW.10, Rawamangun, Kec. Pulo Gadung, Jakarta Timur 13220",
    "lat": -6.196926586,
    "lng": 106.8831012,
    "latitude": -6.196926586,
    "longitude": 106.8831012,
    "email": "store.balaipustaka@familymartindonesia.com",
    "storePhone": "081119232140",
    "storeHead": "Meita Eka Wulandari",
    "areaManager": "Reza Fitriadi",
    "areaManagerEmail": "reza.fitriadi@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0297",
    "name": "PROMINENCE TOWER (ALAM SUTRA)",
    "type": "Office",
    "city": "Tangerang",
    "address": "The Prominence Office Tower Alam Sutra, Lantai LG - Unit LG6, Jl. Jalur Sutera Barat No.15, RT.003/RW.006, Panunggangan Timur, Alam Sutera, Tangerang, Banten 15143",
    "lat": -6.2252,
    "lng": 106.65487,
    "latitude": -6.2252,
    "longitude": 106.65487,
    "email": "store.prominencetower@familymartindonesia.com",
    "storePhone": "081119900878",
    "storeHead": "Andika Raya Kelana",
    "areaManager": "Ahmad Subhan Maulana",
    "areaManagerEmail": "ahmad.maulana@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0298",
    "name": "WISMA NUGRA SANTANA",
    "type": "Office",
    "city": "Jakarta Pusat",
    "address": "Wisma Nugra Santana, Lobby area, Jl.  Jendral Sudirman Kav. 7-8, Jakarta Pusat.",
    "lat": -6.20838,
    "lng": 106.82134,
    "latitude": -6.20838,
    "longitude": 106.82134,
    "email": "store.wismanugrasantana@familymartindonesia.com",
    "storePhone": "081119920451",
    "storeHead": "Taffana Azlya",
    "areaManager": "Rosita",
    "areaManagerEmail": "rosita@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0299",
    "name": "MENARA DANAREKSA (GAMBIR)",
    "type": "Office",
    "city": "Jakarta Pusat",
    "address": "Menara Danareksa, Lantai P1, Jl.  Medan Merdeka Selatan No. 14, Jakarta Pusat.",
    "lat": -6.1816,
    "lng": 106.8254,
    "latitude": -6.1816,
    "longitude": 106.8254,
    "email": "store.danareksa@familymartindonesia.com",
    "storePhone": "081119900879",
    "storeHead": "Rido Ramadhani",
    "areaManager": "Rahmat Nopriansyah",
    "areaManagerEmail": "rahmat.nopriansyah@familymartindonesia.com",
    "regionalManager": "Ceacillia Rica Ekawati",
    "regionalManagerEmail": "cecillia.ekawati@familymartindonesia.com"
  },
  {
    "code": "0300",
    "name": "PONDOK GEDE",
    "type": "CVS",
    "city": "Bekasi",
    "address": "Jl. Jatiwaringin No. 49, RT 001 RW 13, Kel. Jatiwaringin, Kec. Pondok Gede, Kota Bekasi",
    "lat": -6.28253,
    "lng": 106.91393,
    "latitude": -6.28253,
    "longitude": 106.91393,
    "email": "store.pondokgede@familymartindonesia.com",
    "storePhone": "081119236629",
    "storeHead": "Muhammad Zaky Zachary",
    "areaManager": "Reinaldi",
    "areaManagerEmail": "reinaldi@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0301",
    "name": "GEDUNG HIJAU (P.PINANG)",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Terusan Gedung Hijau No. 2, Blok PA Persil No. 11, RT/RW : 012/13, Kel. Pondok Pinang, Kec. Kebayoran Lama, Jakarta Selatan 12310",
    "lat": -6.277120521,
    "lng": 106.7762646,
    "latitude": -6.277120521,
    "longitude": 106.7762646,
    "email": "store.gedunghijau@familymartindonesia.com",
    "storePhone": "081190019588",
    "storeHead": "Alifkha Maulana Sulton",
    "areaManager": "Amir Ashari",
    "areaManagerEmail": "amir.ashari@familymartindonesia.com",
    "regionalManager": "Muhammad Esa Mulya Nugraha",
    "regionalManagerEmail": "esa.nugraha@familymartindonesia.com"
  },
  {
    "code": "0303",
    "name": "PLAZA PONDOK INDAH",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Plaza 1 Pondok Indah Blok UA No 32, Pondok Indah, Jakarta Selatan",
    "lat": -6.28378,
    "lng": 106.78109,
    "latitude": -6.28378,
    "longitude": 106.78109,
    "email": "store.plazapondokindah@familymartindonesia.com",
    "storePhone": "081119903433",
    "storeHead": "Adytiawarman",
    "areaManager": "Amir Ashari",
    "areaManagerEmail": "amir.ashari@familymartindonesia.com",
    "regionalManager": "Muhammad Esa Mulya Nugraha",
    "regionalManagerEmail": "esa.nugraha@familymartindonesia.com"
  },
  {
    "code": "0304",
    "name": "BRI II (SUDIRMAN)",
    "type": "Office",
    "city": "Jakarta Pusat",
    "address": "Gedung Center Park BRI, Lantai Dasar, Suite CP-012 dan CP-012A, Jl. Jenderal Sudirman kav. 44-46, Jakarta",
    "lat": -6.21635,
    "lng": 106.81456,
    "latitude": -6.21635,
    "longitude": 106.81456,
    "email": "store.bri2@familymartindonesia.com",
    "storePhone": "081119230761",
    "storeHead": "Muhammad Alfi Djanuar",
    "areaManager": "Demas Ramanda",
    "areaManagerEmail": "demas.ramanda@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0305",
    "name": "GARUDA HO (TANGERANG)",
    "type": "Office",
    "city": "Tangerang",
    "address": "Garuda Sentra Operasi Lantai GF, Lobby area Soekarno-Hatta International Airport Jalan M1, RT.001/RW.010, Cengkareng, Tangerang-Banten",
    "lat": -6.13112,
    "lng": 106.6452,
    "latitude": -6.13112,
    "longitude": 106.6452,
    "email": "store.garuda@familymartindonesia.com",
    "storePhone": "081119230763",
    "storeHead": "Yunita Wulandari",
    "areaManager": "Iqbal Muflih",
    "areaManagerEmail": "iqbal.muflih@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0310",
    "name": "CYBER 2 (KUNINGAN)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "CYBER 2 TOWER, Basement 1 Unit C, JI. H.R. Rasuna Said Kav. X-5 No. 13, Kuningan, Jakarta Selatan",
    "lat": -6.22634,
    "lng": 106.83236,
    "latitude": -6.22634,
    "longitude": 106.83236,
    "email": "store.cyber2@familymartindonesia.com",
    "storePhone": "081119938563",
    "storeHead": "Fahrul",
    "areaManager": "Mohhamad Sofyan",
    "areaManagerEmail": "mohhamad.sofyan@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0311",
    "name": "BENDUNGAN HILIR",
    "type": "CVS",
    "city": "Jakarta Pusat",
    "address": "Jl. Bendungan Hilir Raya No.25, RT. 002/RW. 001, Kel. Bendungan Hilir,  Kec. Tanah Abang, Jakarta Pusat",
    "lat": -6.21329,
    "lng": 106.8128,
    "latitude": -6.21329,
    "longitude": 106.8128,
    "email": "store.benhill@familymartindonesia.com",
    "storePhone": "081119938564",
    "storeHead": "Muhammad Fathurahman",
    "areaManager": "Demas Ramanda",
    "areaManagerEmail": "demas.ramanda@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0312",
    "name": "KEMANG PRATAMA BEKASI",
    "type": "CVS",
    "city": "Bekasi",
    "address": "Ruko Kemang Pratama Blok/No Kav. AM-05 C, Kelurahan Bojong Rawalumbu, Kecamatan Rawalumbu, Bekasi, Jawa Barat",
    "lat": -6.27631,
    "lng": 106.98881,
    "latitude": -6.27631,
    "longitude": 106.98881,
    "email": "store.kemangpratama@familymartindonesia.com",
    "storePhone": "081119268659",
    "storeHead": "Aura Bulan Rachman",
    "areaManager": "Rheza Fakhrian Sampurno",
    "areaManagerEmail": "rheza.sampurno@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0313",
    "name": "ELECTRONIC CITY CINERE",
    "type": "CVS",
    "city": "Depok",
    "address": "Electronic City, JI. Cinere Raya Blok MB No. 10, Cinere, Depok 16514",
    "lat": -6.33027,
    "lng": 106.78399,
    "latitude": -6.33027,
    "longitude": 106.78399,
    "email": "store.cinereraya@familymartindonesia.com",
    "storePhone": "081119938562",
    "storeHead": "Rendi Hidayat",
    "areaManager": "Rhobbyatin Muhlida",
    "areaManagerEmail": "rhobbyatin.muhlida@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0314",
    "name": "KARET PEDURENAN",
    "type": "Container",
    "city": "Jakarta Selatan",
    "address": "Jl. Pedurenan Masjid Raya No. 46 G&H, Kec. Setiabudi,  Kel. Karet Kuningan. Jakarta Selatan",
    "lat": -6.22123,
    "lng": 106.83004,
    "latitude": -6.22123,
    "longitude": 106.83004,
    "email": "store.karetpedurenan@familymartindonesia.com",
    "storePhone": "081119267959",
    "storeHead": "Ari Oktavianto",
    "areaManager": "Doni Ris Rinandar",
    "areaManagerEmail": "doni.rinandar@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0316",
    "name": "MENARA KADIN (SETIABUDI)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Menara Kadin, Basement 1, Jl. HR Rasuna Said blok X-5, Kav.  2&3, Jakarta Selatan",
    "lat": -6.23216,
    "lng": 106.83176,
    "latitude": -6.23216,
    "longitude": 106.83176,
    "email": "store.menarakadin@familymartindonesia.com",
    "storePhone": "081119267960",
    "storeHead": "Nur Wydia",
    "areaManager": "Mohhamad Sofyan",
    "areaManagerEmail": "mohhamad.sofyan@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0317",
    "name": "SATRIO TOWER (KUNINGAN)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Satrio Tower, Lt. B3-01, Jl. Prof. Dr. Satrio Kav. C4 , Kuningan, Jakarta Selatan 12950",
    "lat": -6.22507,
    "lng": 106.82852,
    "latitude": -6.22507,
    "longitude": 106.82852,
    "email": "store.satriotower@familymartindonesia.com",
    "storePhone": "081119278286",
    "storeHead": "Rizki Ferdiansyah",
    "areaManager": "Ahid",
    "areaManagerEmail": "ahid@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0318",
    "name": "CONDET",
    "type": "CVS",
    "city": "Jakarta Timur",
    "address": "Jl.  Raya Condet,  RT. 005, RW. 03, Kelurahan Balekambang, Kecamatan Krama tjati, Jakarta Timur",
    "lat": -6.29395,
    "lng": 106.85581,
    "latitude": -6.29395,
    "longitude": 106.85581,
    "email": "store.condet@familymartindonesia.com",
    "storePhone": "081119276557",
    "storeHead": "Nur Afiyya Salsabila",
    "areaManager": "Fatmi Munajatul Inayah",
    "areaManagerEmail": "fatmi.inayah@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0319",
    "name": "PLAZA SENTRAL (SETIABUDI)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Plaza Sentral, Gd. Annex LT P1 & P2, Jl. Jendral Sudirman No. 47, Jakarta Selatan",
    "lat": -6.21625,
    "lng": 106.81676,
    "latitude": -6.21625,
    "longitude": 106.81676,
    "email": "store.plazasentral@familymartindonesia.com",
    "storePhone": "081119268658",
    "storeHead": "Andini Putri Kamila",
    "areaManager": "Ahid",
    "areaManagerEmail": "ahid@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0320",
    "name": "JATI ASIH",
    "type": "CVS",
    "city": "Bekasi",
    "address": "Jl. Wibawa Mukti II No.37B RT. 003 RW 005, Kel. Jati Asih, Kec. Jati Asih, Bekasi",
    "lat": -6.29557,
    "lng": 106.95959,
    "latitude": -6.29557,
    "longitude": 106.95959,
    "email": "store.jatiasih@familymartindonesia.com",
    "storePhone": "081119278288",
    "storeHead": "Rizki Wibisono Zainuddin Putra",
    "areaManager": "Rheza Fakhrian Sampurno",
    "areaManagerEmail": "rheza.sampurno@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0323",
    "name": "LIPPO MALL PURI",
    "type": "Mall",
    "city": "Jakarta Barat",
    "address": "Lippo Mall Puri, Lantai / unit : LG-IA-02, Jl. Puri Indah Raya, RT.3/RW.2, Kembangan Selatan, Kec. Kembangan, Jakarta Barat 11610",
    "lat": -6.187617408586879,
    "lng": 106.73908304907555,
    "latitude": -6.187617408586879,
    "longitude": 106.73908304907555,
    "email": "store.lippomallpuri@familymartindonesia.com",
    "storePhone": "081119959741",
    "storeHead": "Zalfa Syaputra",
    "areaManager": "Muhamad Ismail",
    "areaManagerEmail": "muhamad.ismail@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0324",
    "name": "PALMERAH",
    "type": "CVS",
    "city": "Jakarta Pusat",
    "address": "Jl. Palmerah Timur No.13 RT.03 RW.01, Kel. Gelora, Kec. Tanah Abang, Jakarta pusat 10270",
    "lat": -6.207251748366314,
    "lng": 106.79687083365761,
    "latitude": -6.207251748366314,
    "longitude": 106.79687083365761,
    "email": "store.palmerah@familymartindonesia.com",
    "storePhone": "081119278287",
    "storeHead": "Erlinda",
    "areaManager": "Muhammad Fadil",
    "areaManagerEmail": "muhammad.fadil@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0325",
    "name": "MERIAL TOWER RS PELNI",
    "type": "Hotel/ Rumah Sakit",
    "city": "Jakarta Barat",
    "address": "MERIAL Tower RS PELNI, Lantai 2, Retail No. 4, JI. K.S. Tubun No.92-94, Slipi, Kec. Palmerah, Jakarta Barat 11410",
    "lat": -6.192625,
    "lng": 106.80487,
    "latitude": -6.192625,
    "longitude": 106.80487,
    "email": "store.rspelni@familymartindonesia.com",
    "storePhone": "081119278284",
    "storeHead": "Hani Andini",
    "areaManager": "Abdul Khair",
    "areaManagerEmail": "abdul.khair@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0326",
    "name": "ARTHA GRAHA (SUDIRMAN)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Gedung Artha Graha, Lantai Basement-1, Jl. Jend. Sudirman Kav. 52-53, RT.5/RW.3, Senayan, Kec. Kebayoran Baru, Jakarta Selatan 12190",
    "lat": -6.22428,
    "lng": 106.81112,
    "latitude": -6.22428,
    "longitude": 106.81112,
    "email": "store.arthagraha@familymartindonesia.com",
    "storePhone": "081110518728",
    "storeHead": "Tiara Rahmatika",
    "areaManager": "Ardianto Prayogo",
    "areaManagerEmail": "ardianto.prayogo@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0327",
    "name": "STASIUN PONDOK RANJI",
    "type": "Public Area",
    "city": "Tangerang Selatan",
    "address": "Emplasemen Stasiun Pondok Ranji, Jl. W.R. Supratman RT.04/RW.02,  Kel. Pondok Ranji, Kec. Ciputat Timur, Tangerang Selatan",
    "lat": -6.27599,
    "lng": 106.74479,
    "latitude": -6.27599,
    "longitude": 106.74479,
    "email": "store.stpondokranji@familymartindonesia.com",
    "storePhone": "081119949092",
    "storeHead": "Maya Puji Astuti",
    "areaManager": "Alvi Naldi",
    "areaManagerEmail": "alvi.naldi@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0328",
    "name": "MARGONDA RESIDENCE 3 APARTEMEN",
    "type": "Housing",
    "city": "Depok",
    "address": "Apartement Margonda Residence 3, Jl. Margonda No.Kav. 88, Kemiri Muka, Kecamatan Beji, Kota Depok, Jawa Barat 16423",
    "lat": -6.38587,
    "lng": 106.8266,
    "latitude": -6.38587,
    "longitude": 106.8266,
    "email": "store.margondaresidence3@familymartindonesia.com",
    "storePhone": "081119967484",
    "storeHead": "Cahyani Amalia",
    "areaManager": "David Nurrahman",
    "areaManagerEmail": "david.nurrahman@familymartindonesia.com",
    "regionalManager": "Ceacillia Rica Ekawati",
    "regionalManagerEmail": "cecillia.ekawati@familymartindonesia.com"
  },
  {
    "code": "0329",
    "name": "MENARA BRILIAN (GATOT SUBROTO)",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Menara BRILiaN, Lt.1, Minimarket I-17, Jl. Gatot Subroto No. 177A, RT 009 RW 01, Menteng Dalam, Tebet, Jakarta Selatan 12870",
    "lat": -6.2405,
    "lng": 106.83623,
    "latitude": -6.2405,
    "longitude": 106.83623,
    "email": "store.menarabrilian@familymartindonesia.com",
    "storePhone": "081119940754",
    "storeHead": "Fiya Noviyanti",
    "areaManager": "Mohhamad Sofyan",
    "areaManagerEmail": "mohhamad.sofyan@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0330",
    "name": "KOMANDO RAYA - MCC",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Komando Raya No. 43, RT.012/001, Kel. Kuningan, Kec. Setiabudi, Jakarta Selatan 12920",
    "lat": -6.21289,
    "lng": 106.82171,
    "latitude": -6.21289,
    "longitude": 106.82171,
    "email": "store.komandoraya@familymartindonesia.com",
    "storePhone": "081119966818",
    "storeHead": "Siti Nurhalimah",
    "areaManager": "Rosita",
    "areaManagerEmail": "rosita@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0331",
    "name": "THE MANSION KEMAYORAN",
    "type": "FamiSuper",
    "city": "Jakarta Pusat",
    "address": "Apartemen The Mansion, Dukuh Golf Kemayoran - Tower Jasmine, unit JMN-06A Jl Trembesi Blok D 4, Bandar Baru, Kec. Kemayoran, Jakarta Utara 14410",
    "lat": -6.1465229171187685,
    "lng": 106.85270058692748,
    "latitude": -6.1465229171187685,
    "longitude": 106.85270058692748,
    "email": "store.themansion@familymartindonesia.com",
    "storePhone": "081119971132",
    "storeHead": "Mega Indriani Saputri",
    "areaManager": "Satrio Handoyo",
    "areaManagerEmail": "satrio.handoyo@familymartindonesia.com",
    "regionalManager": "Sariyo, SS",
    "regionalManagerEmail": "sariyo@familymartindonesia.com"
  },
  {
    "code": "0332",
    "name": "SEDAYU CITY",
    "type": "Housing",
    "city": "Jakarta Timur",
    "address": "Rukan Boulevard Raya Blok B No. 039 dan 050, Sedayu City,  Kel. Cakung Timur, Kec. Cakung, Jakarta Timur",
    "lat": -6.16333,
    "lng": 106.92593,
    "latitude": -6.16333,
    "longitude": 106.92593,
    "email": "store.sedayucity@familymartindonesia.com",
    "storePhone": "081119966819",
    "storeHead": "Fitri Meliana",
    "areaManager": "Ardianto Prayogo",
    "areaManagerEmail": "ardianto.prayogo@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0334",
    "name": "MAYAPADA 1",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Mayapada Tower 1, Area Foodcourt B1, Jl. Jendral Sudirman Kav.28,  Kel.Karet, Kec.Setiabudi, Jakarta Selatan 12920",
    "lat": -6.213843,
    "lng": 106.820299,
    "latitude": -6.213843,
    "longitude": 106.820299,
    "email": "store.mayapada1@familymartindonesia.com",
    "storePhone": "081119964386",
    "storeHead": "Zahra Femylia",
    "areaManager": "Rosita",
    "areaManagerEmail": "rosita@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0335",
    "name": "CEMPAKA PUTIH RAYA",
    "type": "CVS",
    "city": "Jakarta Pusat",
    "address": "Jl. Cempaka Putih Raya No. 102, RT.6/RW.6 Kec. Cempaka Putih, Jakarta Pusat 10510",
    "lat": -6.17631,
    "lng": 106.87252,
    "latitude": -6.17631,
    "longitude": 106.87252,
    "email": "store.cempakaputihraya@familymartindonesia.com",
    "storePhone": "081110518730",
    "storeHead": "Teguh Aditya",
    "areaManager": "Reza Fitriadi",
    "areaManagerEmail": "reza.fitriadi@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0336",
    "name": "MAGGIORE SQUARE",
    "type": "CVS",
    "city": "Tangerang",
    "address": "Ruko Maggiore Square No. 60A & 61A, Jl. Spring Boulevard, Cihuni, Pagedangan,Tangerang, Banten",
    "lat": -6.273101369554044,
    "lng": 106.63754124459952,
    "latitude": -6.273101369554044,
    "longitude": 106.63754124459952,
    "email": "store.maggioresquare@familymartindonesia.com",
    "storePhone": "081110507259",
    "storeHead": "Muhammad Adryan Hidayat",
    "areaManager": "Vindia Wulandari",
    "areaManagerEmail": "vindia.wulandari@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0338",
    "name": "SALEMBA TENGAH",
    "type": "CVS",
    "city": "Jakarta Pusat",
    "address": "Jl. Salemba Tengah No. 17, Kel. Paseban, Kec. Senen, Jakarta Pusat 10440",
    "lat": -6.19355,
    "lng": 106.84959,
    "latitude": -6.19355,
    "longitude": 106.84959,
    "email": "store.salembatengah@familymartindonesia.com",
    "storePhone": "081110512152",
    "storeHead": "A Gina Suciyana",
    "areaManager": "Taufiq Qurohman",
    "areaManagerEmail": "taufiq.qurohman@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0339",
    "name": "BINTARO SEKTOR 7",
    "type": "CVS",
    "city": "Tangerang Selatan",
    "address": "Jl. Moh. Husni Thamrin Blok G-05, Pondok Jaya, Pondok Aren Tangerang Selatan, Banten 15222",
    "lat": -6.27342,
    "lng": 106.72319,
    "latitude": -6.27342,
    "longitude": 106.72319,
    "email": "store.bintarosektor7@familymartindonesia.com",
    "storePhone": "081110512153",
    "storeHead": "Jessica Prabandari",
    "areaManager": "Alvi Naldi",
    "areaManagerEmail": "alvi.naldi@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0340",
    "name": "KOMPAS (PALMERAH SELATAN)",
    "type": "Office",
    "city": "Jakarta Pusat",
    "address": "Gedung Kompas Gramedia Jl. Palmerah Selatan No.22-28, Kel. Gelora, Kec. Tanah Abang, Jakarta Pusat, 10270",
    "lat": -6.21095,
    "lng": 106.79541,
    "latitude": -6.21095,
    "longitude": 106.79541,
    "email": "store.kompaspalmerah@familymartindonesia.com",
    "storePhone": "081110506754",
    "storeHead": "Indra Purwantoro",
    "areaManager": "Muhammad Fadil",
    "areaManagerEmail": "muhammad.fadil@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0341",
    "name": "TOYOTA PLANT 2 KARAWANG",
    "type": "Koperasi",
    "city": "Karawang",
    "address": "Jalan permata Raya Lot DD-1, Kawasan Industri KIIC (Tol Jakarta-Cikampek KM47) Karawang, Jawa Barat 41361",
    "lat": -6.3579814849236564,
    "lng": 107.29840934276504,
    "latitude": -6.3579814849236564,
    "longitude": 107.29840934276504,
    "email": "store.toyomartplant2@familymartindonesia.com",
    "storePhone": "081119983164",
    "storeHead": "Yulia Anggraeni",
    "areaManager": "Nuryaman",
    "areaManagerEmail": "nuryaman@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0342",
    "name": "BENTON JUNCTION",
    "type": "CVS",
    "city": "Tangerang",
    "address": "Jl. Boulevard Palem Raya GF Unit No.38#16, Lippo Karawaci 1200, Curuh, Neglasari, Kelapa Dua,Tangerang, Banten 15810",
    "lat": -6.22856,
    "lng": 106.60909,
    "latitude": -6.22856,
    "longitude": 106.60909,
    "email": "store.bentonjunction@familymartindonesia.com",
    "storePhone": "081110524837",
    "storeHead": "Adi Saefullah Fatah",
    "areaManager": "Muhammad Arif Ikhsandi",
    "areaManagerEmail": "muhammad.ikhsandi@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0343",
    "name": "ELECTRONIC CITY TEBET",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Tebet Raya No. 29 RT001/RW.002 Kel. Tebet Timur, Tebet, Jakarta Selatan 12820",
    "lat": -6.22936,
    "lng": 106.85366,
    "latitude": -6.22936,
    "longitude": 106.85366,
    "email": "store.electroniccitytebet@familymartindonesia.com",
    "storePhone": "081112518761",
    "storeHead": "Zidan Maulana Saputra",
    "areaManager": "Ikhwan Nurfalah",
    "areaManagerEmail": "ikhwan.nurfalah@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0344",
    "name": "BUDI RAYA KEMANGGISAN",
    "type": "CVS",
    "city": "Jakarta Barat",
    "address": "Jl. Budi Raya No.7H RT. 001/009, Kel. Kemanggisan, Kec. Palmerah  Jakarta Barat 11530",
    "lat": -6.19234741614108,
    "lng": 106.78249332891315,
    "latitude": -6.19234741614108,
    "longitude": 106.78249332891315,
    "email": "store.budirayakemanggisan@familymartindonesia.com",
    "storePhone": "081110524838",
    "storeHead": "Muhammad Akbar Fadilah",
    "areaManager": "Abdul Khair",
    "areaManagerEmail": "abdul.khair@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0345",
    "name": "TOMANG RAYA",
    "type": "CVS",
    "city": "Jakarta Pusat",
    "address": "Jl.Mandala Raya No.7 RT.001/002, Tomang, Grogol Petamburan Jakarta Barat 11440",
    "lat": -6.17616,
    "lng": 106.79913,
    "latitude": -6.17616,
    "longitude": 106.79913,
    "email": "store.tomangraya@familymartindonesia.com",
    "storePhone": "081112106451",
    "storeHead": "Duta Supriatna",
    "areaManager": "Muhammad Fadil",
    "areaManagerEmail": "muhammad.fadil@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0346",
    "name": "TEBET BARAT",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Tebet Barat VIII No.18, RT.1/RW.4, Tebet Barat, Kec. Tebet, Jakarta Selatan 12810",
    "lat": -6.23545,
    "lng": 106.8485,
    "latitude": -6.23545,
    "longitude": 106.8485,
    "email": "store.tebetbarat@familymartindonesia.com",
    "storePhone": "081112106450",
    "storeHead": "Moamar Rieslan",
    "areaManager": "Ikhwan Nurfalah",
    "areaManagerEmail": "ikhwan.nurfalah@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0347",
    "name": "RS UNIVERSITAS INDONESIA",
    "type": "Container",
    "city": "Depok",
    "address": "RS Universitas Indonesia, Jl. Prof. DR. Bahder Djohan, Pondok Cina, Beji, Depok 16424, Jawa Barat",
    "lat": -6.37262,
    "lng": 106.82821,
    "latitude": -6.37262,
    "longitude": 106.82821,
    "email": "store.ui@familymartindonesia.com",
    "storePhone": "081110507260",
    "storeHead": "Reyhan Ferdiansah",
    "areaManager": "Mochamad Ahmadi",
    "areaManagerEmail": "mochamad.ahmadi@familymartindonesia.com",
    "regionalManager": "Ceacillia Rica Ekawati",
    "regionalManagerEmail": "cecillia.ekawati@familymartindonesia.com"
  },
  {
    "code": "0348",
    "name": "FATMAWATI RAYA",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Fatmawati Raya no. 4D, RT.001/RW. 004, Kel. Cilandak Barat Jakarta Selatan",
    "lat": -6.29336,
    "lng": 106.79501,
    "latitude": -6.29336,
    "longitude": 106.79501,
    "email": "store.fatmawatiraya@familymartindonesia.com",
    "storePhone": "081112111775",
    "storeHead": "Muhammad Shadam",
    "areaManager": "Rhobbyatin Muhlida",
    "areaManagerEmail": "rhobbyatin.muhlida@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0349",
    "name": "PAHLAWAN REVOLUSI",
    "type": "CVS",
    "city": "Jakarta Timur",
    "address": "Jl. Pahlawan Revolusi No. 67, Kelurahan Pondok Bambu, Kecamatan Duren Sawit, Jakarta Timur",
    "lat": -6.23496,
    "lng": 106.89695,
    "latitude": -6.23496,
    "longitude": 106.89695,
    "email": "store.pahlawanrevolusi@familymartindonesia.com",
    "storePhone": "081112111773",
    "storeHead": "Widia Wati",
    "areaManager": "M Rizki Dharma Subagja",
    "areaManagerEmail": "m.subagja@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0351",
    "name": "RADIO DALAM",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Radio Dalam Raya No. 2 RT.006/RW.013, (Sebelah Fuji Image Plaza) Kel. Gandaria Utara, Kebayoran Baru, Jakarta Selatan 12140",
    "lat": -6.25546,
    "lng": 106.79015,
    "latitude": -6.25546,
    "longitude": 106.79015,
    "email": "store.radiodalam@familymartindonesia.com",
    "storePhone": "081112518760",
    "storeHead": "Muhammad Yusuf",
    "areaManager": "Amir Ashari",
    "areaManagerEmail": "amir.ashari@familymartindonesia.com",
    "regionalManager": "Muhammad Esa Mulya Nugraha",
    "regionalManagerEmail": "esa.nugraha@familymartindonesia.com"
  },
  {
    "code": "0352",
    "name": "TAMAN SURYA",
    "type": "CVS",
    "city": "Jakarta Barat",
    "address": "Jl. Taman Surya Indah II Blok C1 No.57, RT.005/015 Kel. Pegadungan, Kec. Kalideres, Jakarta Barat 11730",
    "lat": -6.13487,
    "lng": 106.71631,
    "latitude": -6.13487,
    "longitude": 106.71631,
    "email": "store.tamansurya@familymartindonesia.com",
    "storePhone": "081112111774",
    "storeHead": "Reffi Al Fareza",
    "areaManager": "Iqbal Muflih",
    "areaManagerEmail": "iqbal.muflih@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0353",
    "name": "WIKA TOWER II",
    "type": "Office",
    "city": "Jakarta Timur",
    "address": "WIKA Tower 2, Lt. LG (Parkiran motor listrik) Jl. DI. Panjaitan No.Kav 10 1, RT.1/RW.11, Cipinang Cempedak, Kecamatan Jatinegara, Jakarta Timur 13340",
    "lat": -6.24156,
    "lng": 106.87647,
    "latitude": -6.24156,
    "longitude": 106.87647,
    "email": "store.wikatower2@familymartindonesia.com",
    "storePhone": "081112111772",
    "storeHead": "Putri Dwi Anjani",
    "areaManager": "Ikhwan Nurfalah",
    "areaManagerEmail": "ikhwan.nurfalah@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0354",
    "name": "PERCETAKAN NEGARA",
    "type": "CVS",
    "city": "Jakarta Pusat",
    "address": "Jl. Percetakan Negara No.78 RT 001/003 Kel. Rawasari, Kec. Cempaka Putih, Jakarta Pusat",
    "lat": -6.190159902,
    "lng": 106.858678,
    "latitude": -6.190159902,
    "longitude": 106.858678,
    "email": "store.percetakannegara@familymartindonesia.com",
    "storePhone": "081190019587",
    "storeHead": "Lathifah Amatillah",
    "areaManager": "Taufiq Qurohman",
    "areaManagerEmail": "taufiq.qurohman@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0355",
    "name": "ADM SUNTER VLC",
    "type": "Koperasi",
    "city": "Jakarta Utara",
    "address": "PT Astra Daihatsu Motor - VLC Jl. Danau Sunter Selatan, Sunter Jaya, Tj. Priok, Jakarta Utara",
    "lat": -6.14554,
    "lng": 106.8857,
    "latitude": -6.14554,
    "longitude": 106.8857,
    "email": "store.admsuntervlc@familymartindonesia.com",
    "storePhone": "081112507157",
    "storeHead": "Rivanka Pranata",
    "areaManager": "Rahmat Widodo",
    "areaManagerEmail": "rahmat.widodo@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0356",
    "name": "CIRENDEU RAYA",
    "type": "CVS",
    "city": "Tangerang Selatan",
    "address": "Jl. Rajawali I No. 54C & 54D RT.005/RW.05 Pisangan, Ciputat Timur, Tangerang Selatan",
    "lat": -6.32285,
    "lng": 106.76773,
    "latitude": -6.32285,
    "longitude": 106.76773,
    "email": "store.cirendeuraya@familymartindonesia.com",
    "storePhone": "081112518764",
    "storeHead": "Gusti Kurnia",
    "areaManager": "Poltak Boy Martins Ramayanto Siburian",
    "areaManagerEmail": "poltak.siburian@familymartindonesia.com",
    "regionalManager": "Muhammad Esa Mulya Nugraha",
    "regionalManagerEmail": "esa.nugraha@familymartindonesia.com"
  },
  {
    "code": "0357",
    "name": "CINERE 8",
    "type": "CVS",
    "city": "Depok",
    "address": "Jl. Cinere Raya No. 8, Unit 3 & 4 RT002/RW.012 Kel. Cinere, Depok - Jawa Barat",
    "lat": -6.34564,
    "lng": 106.77743,
    "latitude": -6.34564,
    "longitude": 106.77743,
    "email": "store.cinere8@familymartindonesia.com",
    "storePhone": "081112518762",
    "storeHead": "Rahma Tirana",
    "areaManager": "Rhobbyatin Muhlida",
    "areaManagerEmail": "rhobbyatin.muhlida@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0358",
    "name": "KOTA WISATA",
    "type": "CVS",
    "city": "Bogor",
    "address": "Jl. Raya Kota Wisata, Ruko Madison Blok SHC 3 No. 5, Kota Wisata Cibubur,Kec. Gunung Putri, Kab. Bogor,",
    "lat": -6.35037,
    "lng": 106.96207,
    "latitude": -6.35037,
    "longitude": 106.96207,
    "email": "store.kotawisata@familymartindonesia.com",
    "storePhone": "081112541626",
    "storeHead": "Murni Lestari",
    "areaManager": "M Rizki Dharma Subagja",
    "areaManagerEmail": "m.subagja@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0359",
    "name": "BOJONGSARI DEPOK",
    "type": "CVS",
    "city": "Depok",
    "address": "Jl. Raya Parung Ciputat No.43, Kec. Bojongsari, Depok - Jawa Barat",
    "lat": -6.402082208948801,
    "lng": 106.74194399140444,
    "latitude": -6.402082208948801,
    "longitude": 106.74194399140444,
    "email": "store.bojongsari@familymartindonesia.com",
    "storePhone": "081112507159",
    "storeHead": "Muji Hidayat",
    "areaManager": "Rozi Maiza Putra",
    "areaManagerEmail": "rozi.putra@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0360",
    "name": "RADIN INTEN",
    "type": "CVS",
    "city": "Jakarta Timur",
    "address": "Jl. Radin Inten II No. 7 RT.008/RW.010 Kel. Duren Sawit, Jakarta Timur",
    "lat": -6.22548,
    "lng": 106.9229,
    "latitude": -6.22548,
    "longitude": 106.9229,
    "email": "store.radeninten@familymartindonesia.com",
    "storePhone": "081112518763",
    "storeHead": "Sella Yulianti",
    "areaManager": "Rheza Fakhrian Sampurno",
    "areaManagerEmail": "rheza.sampurno@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0361",
    "name": "TUGU TANI",
    "type": "CVS",
    "city": "Jakarta Pusat",
    "address": "JL. H.M.I Ridwan Rais 7-B (Depan Tugu Tani) Jakarta Pusat",
    "lat": -6.18196,
    "lng": 106.83431,
    "latitude": -6.18196,
    "longitude": 106.83431,
    "email": "store.tugutani@familymartindonesia.com",
    "storePhone": "081190028029",
    "storeHead": "Sugiarto",
    "areaManager": "Taufiq Qurohman",
    "areaManagerEmail": "taufiq.qurohman@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0364",
    "name": "CHANDRA ASRI PP",
    "type": "Koperasi",
    "city": "Cilegon",
    "address": "Jl. Raya Anyer-Sirih No.KM. 123, Gunungsugih Ciwandan Cilegon Banten Jawa Barat",
    "lat": -6.03651,
    "lng": 105.93229,
    "latitude": -6.03651,
    "longitude": 105.93229,
    "email": "store.chandraasripp@familymartindonesia.com",
    "storePhone": "081190030797",
    "storeHead": "Neta Syaharani",
    "areaManager": "Hikmatullah",
    "areaManagerEmail": "hikmatullah@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0365",
    "name": "MUARA KARANG",
    "type": "CVS",
    "city": "Jakarta Utara",
    "address": "Jl. Muara Karang No.193, Blok A 7 U Kav.4 Kel. Pluit, Kec. Penjaringan Jakarta Utara",
    "lat": -6.1164,
    "lng": 106.77823,
    "latitude": -6.1164,
    "longitude": 106.77823,
    "email": "store.muarakarang@familymartindonesia.com",
    "storePhone": "081112541645",
    "storeHead": "Tiara Sinta Miranda",
    "areaManager": "Kurnia Romadhoni",
    "areaManagerEmail": "kurnia.romadhoni@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0366",
    "name": "GADING MEDITERANIA",
    "type": "Housing",
    "city": "Jakarta Utara",
    "address": "Apartemen Gading Mediterania Tower A Kelapa Gading Jakarta Utara, DKI Jakarta",
    "lat": -6.16339,
    "lng": 106.89275,
    "latitude": -6.16339,
    "longitude": 106.89275,
    "email": "store.gadingmediterania@familymartindonesia.com",
    "storePhone": "081190034846",
    "storeHead": "Faris Ardiansyah",
    "areaManager": "Abdul Wahed",
    "areaManagerEmail": "abdul.wahed@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0367",
    "name": "ANIVA GADING SERPONG",
    "type": "CVS",
    "city": "Tangerang",
    "address": "Aniva Junction F/16 & F/17 Medang, kec. Pagedangan Gading Serpong Tangerang",
    "lat": -6.27275,
    "lng": 106.62059,
    "latitude": -6.27275,
    "longitude": 106.62059,
    "email": "store.anivagadingserpong@familymartindonesia.com",
    "storePhone": "081190013618",
    "storeHead": "Adi Pangestu",
    "areaManager": "Vindia Wulandari",
    "areaManagerEmail": "vindia.wulandari@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0368",
    "name": "PESANGGRAHAN",
    "type": "CVS",
    "city": "Jakarta Barat",
    "address": "Jl. Pesanggrahan No.63A & 63B, Kembangan Selatan, Kembangan, Jakarta Barat",
    "lat": -6.18645,
    "lng": 106.7553,
    "latitude": -6.18645,
    "longitude": 106.7553,
    "email": "store.pesanggrahan@familymartindonesia.com",
    "storePhone": "081112541627",
    "storeHead": "Dinda Anisa Lutfiah",
    "areaManager": "Muhamad Ismail",
    "areaManagerEmail": "muhamad.ismail@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0369",
    "name": "SPBU BP MARGONDA",
    "type": "CVS",
    "city": "Depok",
    "address": "Jl. Margonda No.126 Pondok Cina, Kec. Beji Depok - Jawa Barat",
    "lat": -6.36251,
    "lng": 106.83401,
    "latitude": -6.36251,
    "longitude": 106.83401,
    "email": "store.bpmargonda@familymartindonesia.com",
    "storePhone": "081112541644",
    "storeHead": "Teuku Fadilah",
    "areaManager": "Mochamad Ahmadi",
    "areaManagerEmail": "mochamad.ahmadi@familymartindonesia.com",
    "regionalManager": "Ceacillia Rica Ekawati",
    "regionalManagerEmail": "cecillia.ekawati@familymartindonesia.com"
  },
  {
    "code": "0370",
    "name": "BANGKA RAYA",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Bangka Raya No.31, RT 05/RW 05 Kel. Pela Mampang, Kec.Mampang Prapatan Jakarta Selatan",
    "lat": -6.24336,
    "lng": 106.81594,
    "latitude": -6.24336,
    "longitude": 106.81594,
    "email": "store.bangkaraya@familymartindonesia.com",
    "storePhone": "081190037234",
    "storeHead": "Bilal Syah Ristuhono",
    "areaManager": "Amir",
    "areaManagerEmail": "amir@familymartindonesia.com",
    "regionalManager": "Muhammad Esa Mulya Nugraha",
    "regionalManagerEmail": "esa.nugraha@familymartindonesia.com"
  },
  {
    "code": "0371",
    "name": "TELUK GONG",
    "type": "CVS",
    "city": "Jakarta Utara",
    "address": "Jl. Teluk Gong Raya RT.6/RW.8, Pejagalan, Kec. Penjaringan, Jakarta Utara",
    "lat": -6.13864,
    "lng": 106.77709,
    "latitude": -6.13864,
    "longitude": 106.77709,
    "email": "store.telukgong@familymartindonesia.com",
    "storePhone": "081190028030",
    "storeHead": "Zavarani Vesara",
    "areaManager": "Kurnia Romadhoni",
    "areaManagerEmail": "kurnia.romadhoni@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0372",
    "name": "KAYU JATI",
    "type": "CVS",
    "city": "Jakarta Timur",
    "address": "Jl. Kayu Jati No.1 Blok B Kav.41 RT 001 RW 004 Rawa Mangun, Pulo Gadung, Jakarta Timur",
    "lat": -6.19219,
    "lng": 106.88425,
    "latitude": -6.19219,
    "longitude": 106.88425,
    "email": "store.kayujati@familymartindonesia.com",
    "storePhone": "081190028025",
    "storeHead": "Wilyan Sukirman Putra",
    "areaManager": "Reza Fitriadi",
    "areaManagerEmail": "reza.fitriadi@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0373",
    "name": "CEGER RAYA",
    "type": "CVS",
    "city": "Tangerang Selatan",
    "address": "Jl.Ceger Raya No.11 D -11 F, RT.002/RW.004, Jurangmangu Timur, Pondok Aren, Tangerang Selatan",
    "lat": -6.26246,
    "lng": 106.73683,
    "latitude": -6.26246,
    "longitude": 106.73683,
    "email": "store.cegerraya@familymartindonesia.com",
    "storePhone": "081190028027",
    "storeHead": "Aprilia Anatasya",
    "areaManager": "Alvi Naldi",
    "areaManagerEmail": "alvi.naldi@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0375",
    "name": "SUMMARECON BEKASI",
    "type": "Mall",
    "city": "Bekasi",
    "address": "Summarecom Mall Bekasi BF-IC20, LANTAI BASEMENT - SMB Sentra Summarecon Bekasi, Jl. Boulevard Ahmad Yani, Marga Mulya, Bekasi Utara, Bekasi",
    "lat": -6.22585,
    "lng": 107.00102,
    "latitude": -6.22585,
    "longitude": 107.00102,
    "email": "store.summareconbekasi@familymartindonesia.com",
    "storePhone": "081190037235",
    "storeHead": "Fatkhani Shobrina",
    "areaManager": "Muhamad Angkih Maulana",
    "areaManagerEmail": "muhamad.maulana@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0376",
    "name": "T3 WEST LOBBY BANDARA SOETTA",
    "type": "Airport",
    "city": "Tangerang",
    "address": "Bandara Soekarno – Hatta Terminal 3 West Lobby",
    "lat": -6.11976,
    "lng": 106.66375,
    "latitude": -6.11976,
    "longitude": 106.66375,
    "email": "store.t3westlobby@familymartindonesia.com",
    "storePhone": "081190030987",
    "storeHead": "Raka Adi Tiya",
    "areaManager": "Iqbal Muflih",
    "areaManagerEmail": "iqbal.muflih@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0377",
    "name": "KEMENTERIAN PARIWISATA",
    "type": "Office",
    "city": "Jakarta Pusat",
    "address": "Gedung Sapta Pesona Lt. 1, Jl. Medan Merdeka Barat No.17 RT.2/RW.3, Gambir, Kecamatan Gambir, Jakarta Pusat 10110",
    "lat": -6.1789,
    "lng": 106.8216,
    "latitude": -6.1789,
    "longitude": 106.8216,
    "email": "store.kementrianpariwisata@familymartindonesia.com",
    "storePhone": "081112546443",
    "storeHead": "Anggun Puspita",
    "areaManager": "Tri Mulyadi",
    "areaManagerEmail": "tri.mulyadi@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0378",
    "name": "UIN CIPUTAT",
    "type": "CVS",
    "city": "Tangerang Selatan",
    "address": "Ruko Green Plaza No. 1, Jl. Ir. H. Juanda No. 95 Ciputat, Tangerang Selatan",
    "lat": -6.30589,
    "lng": 106.75716,
    "latitude": -6.30589,
    "longitude": 106.75716,
    "email": "store.uinciputat@familymartindonesia.com",
    "storePhone": "081190028026",
    "storeHead": "Kiel Nurul Fitriyanti",
    "areaManager": "Ima Nur Aisyah",
    "areaManagerEmail": "ima.aisyah@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0379",
    "name": "PINANG RANTI",
    "type": "CVS",
    "city": "Jakarta Timur",
    "address": "Jl.Raya Pondok Gede Pinang Ranti Kec. Makassar Jakarta timur",
    "lat": -6.29068,
    "lng": 106.88395,
    "latitude": -6.29068,
    "longitude": 106.88395,
    "email": "store.pinangranti@familymartindonesia.com",
    "storePhone": "081190017532",
    "storeHead": "Sabilla Oktapia",
    "areaManager": "Reinaldi",
    "areaManagerEmail": "reinaldi@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0380",
    "name": "CILEDUG RAYA",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Ruko Ciledug Blok A Jl. raya Ciledug No.4 Pertukangan Utara Pesanggrahan Jakarta Selatan",
    "lat": -6.23511,
    "lng": 106.74831,
    "latitude": -6.23511,
    "longitude": 106.74831,
    "email": "store.ciledugraya@familymartindonesia.com",
    "storePhone": "081190017531",
    "storeHead": "Desmi Sus Ameliani",
    "areaManager": "Aisyah",
    "areaManagerEmail": "aisyah@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0381",
    "name": "ARJUNA UTARA",
    "type": "CVS",
    "city": "Jakarta Barat",
    "address": "Ruko depan RS UKRIDA, sisi, Ruko Tomang Tol Jl. Arjuna Utara No.8E-F Duri Kepa Kebon Jeruk Jakarta Barat",
    "lat": -6.18561,
    "lng": 106.78069,
    "latitude": -6.18561,
    "longitude": 106.78069,
    "email": "store.arjunautara@familymartindonesia.com",
    "storePhone": "081190034844",
    "storeHead": "Ummi Kultsum",
    "areaManager": "Muhammad Fadil",
    "areaManagerEmail": "muhammad.fadil@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0382",
    "name": "TAMAN PERMATA BUANA",
    "type": "CVS",
    "city": "Jakarta Barat",
    "address": "Ruko Taman Permata Buana, Jl. Pulau Bira Raya Blok D1 No. 16 Kec. Kembangan, Jakarta Barat",
    "lat": -6.17079,
    "lng": 106.74627,
    "latitude": -6.17079,
    "longitude": 106.74627,
    "email": "store.tamanpermatabuana@familymartindonesia.com",
    "storePhone": "081190026829",
    "storeHead": "Sunani Puspita Sari",
    "areaManager": "Muhamad Ismail",
    "areaManagerEmail": "muhamad.ismail@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0383",
    "name": "TAMAN SEMANAN",
    "type": "CVS",
    "city": "Jakarta Barat",
    "address": "Ruko Taman Semanan Indah, Jl.Dharma Kencana Blok C No.47, RT.8/11, Duri Kosambi, Kecamatan Cengkareng Jakarta Barat",
    "lat": -6.16358,
    "lng": 106.72241,
    "latitude": -6.16358,
    "longitude": 106.72241,
    "email": "store.tamansemanan@familymartindonesia.com",
    "storePhone": "081190031247",
    "storeHead": "Nur Fita Sari",
    "areaManager": "Muhamad Ismail",
    "areaManagerEmail": "muhamad.ismail@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0384",
    "name": "MENARA BCA",
    "type": "Office",
    "city": "Jakarta Pusat",
    "address": "Jakarta Pusat 1, RT.1/RW.5, Menteng, Kec. Menteng Kota Jakarta Pusat, Daerah Khusus Ibukota Jakarta",
    "lat": -6.1965,
    "lng": 106.82267,
    "latitude": -6.1965,
    "longitude": 106.82267,
    "email": "store.menarabca@familymartindonesia.com",
    "storePhone": "081190052841",
    "storeHead": "Monika Salma",
    "areaManager": "Lian Rush",
    "areaManagerEmail": "lian.rush@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0385",
    "name": "TELAGA BESTARI",
    "type": "KIOS",
    "city": "Tangerang",
    "address": "Perum Telaga Bestari Jl. Taman Palem Raya F VIII No.21, Wana Kerta, Kec. Sindang Jaya, Kabupaten Tangerang, Banten 15540",
    "lat": -6.193704614,
    "lng": 106.5000982,
    "latitude": -6.193704614,
    "longitude": 106.5000982,
    "email": "store.telagabestari@familymartindonesia.com",
    "storePhone": "081190085171",
    "storeHead": "Amanda Dita Dwi Nugraha",
    "areaManager": "Hikmatullah",
    "areaManagerEmail": "hikmatullah@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0386",
    "name": "PANJANG ARTERI",
    "type": "CVS",
    "city": "Jakarta Barat",
    "address": "Jl. Panjang Arteri Klp. Dua Raya No.2c, RT.4/RW.3 Kebon Jeruk Jakarta Barat",
    "lat": -6.20298,
    "lng": 106.76972,
    "latitude": -6.20298,
    "longitude": 106.76972,
    "email": "store.panjangarteri@familymartindonesia.com",
    "storePhone": "081190031245",
    "storeHead": "Dian Nazar Saputri",
    "areaManager": "Abdul Khair",
    "areaManagerEmail": "abdul.khair@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0387",
    "name": "CITRA RAYA CIKUPA",
    "type": "CVS",
    "city": "Tangerang",
    "address": "Jl. Ruko Taman Palma Blok G1 No. 29 R Citra Raya Cikupa Tangerang Banten",
    "lat": -6.237607772,
    "lng": 106.5240641,
    "latitude": -6.237607772,
    "longitude": 106.5240641,
    "email": "store.citrarayacikupa@familymartindonesia.com",
    "storePhone": "081190077212",
    "storeHead": "Bayu Risky Gumilang",
    "areaManager": "Muhammad Arif Ikhsandi",
    "areaManagerEmail": "muhammad.ikhsandi@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0388",
    "name": "PONDOK KOPI",
    "type": "KIOS",
    "city": "Jakarta Timur",
    "address": "Jl. Nusa Indah Blok 40 No.17B, RT.13/RW.3, Malaka Jaya Duren Sawit Jakarta Timur",
    "lat": -6.219713941,
    "lng": 106.9387944,
    "latitude": -6.219713941,
    "longitude": 106.9387944,
    "email": "store.pondokkopi@familymartindonesia.com",
    "storePhone": "081190031244",
    "storeHead": "Abdullah Al Faroeq",
    "areaManager": "M Rizki Dharma Subagja",
    "areaManagerEmail": "m.subagja@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0389",
    "name": "SETIA BUDI RAYA",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Setia Budi Raya No.14 RT.2/RW.2, Kuningan Setia Budi, Kecamatan Setiabudi, Jakarta Selatan",
    "lat": -6.21051,
    "lng": 106.82322,
    "latitude": -6.21051,
    "longitude": 106.82322,
    "email": "store.setiabudiraya@familymartindonesia.com",
    "storePhone": "081181126762",
    "storeHead": "Marlisa Julya",
    "areaManager": "Lian Rush",
    "areaManagerEmail": "lian.rush@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0390",
    "name": "BINTARA RAYA BEKASI",
    "type": "CVS",
    "city": "Bekasi",
    "address": "Jl. Bintara Ruko Bintara Raya No.11 blok 11 G RT.004/RW.019, Jakasampurna, Bekasi Barat Jawa Barat",
    "lat": -6.233824103,
    "lng": 106.9671704,
    "latitude": -6.233824103,
    "longitude": 106.9671704,
    "email": "store.bintararaya@familymartindonesia.com",
    "storePhone": "081190030796",
    "storeHead": "Achmad Fachrezi",
    "areaManager": "Muhamad Angkih Maulana",
    "areaManagerEmail": "muhamad.maulana@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0391",
    "name": "DAAN MOGOT TGR",
    "type": "CVS",
    "city": "Tangerang",
    "address": "Jl. Daan Mogot 46 RT/RW 001/008, Sukaras,Tangerang -  Banten",
    "lat": -6.17111,
    "lng": 106.6318,
    "latitude": -6.17111,
    "longitude": 106.6318,
    "email": "store.daanmogot@familymartindonesia.com",
    "storePhone": "081190074125",
    "storeHead": "Zidan Muhammad Faizal",
    "areaManager": "Ahmad Subhan Maulana",
    "areaManagerEmail": "ahmad.maulana@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0392",
    "name": "BOULEVARD KELAPA GADING 2",
    "type": "CVS",
    "city": "Jakarta Utara",
    "address": "Jl. Boulevard Raya No.16 11, RT.11/RW.18 Klp. Gading Jakarta Utara Jakarta",
    "lat": -6.16493,
    "lng": 106.9023,
    "latitude": -6.16493,
    "longitude": 106.9023,
    "email": "store.bolevardkelapagading@familymartindonesia.com",
    "storePhone": "081190035152",
    "storeHead": "Ni Made Agustiani",
    "areaManager": "Abdul Wahed",
    "areaManagerEmail": "abdul.wahed@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0393",
    "name": "AGORA THAMRIN NINE",
    "type": "Mall",
    "city": "Jakarta Pusat",
    "address": "Unit L3 i18 Jl. MH Thamrin No.10 Tanah Abang, Kota Jakarta Pusat Jakarta",
    "lat": -6.19908,
    "lng": 106.82125,
    "latitude": -6.19908,
    "longitude": 106.82125,
    "email": "store.agorathamrin@familymartindonesia.com",
    "storePhone": "081190052840",
    "storeHead": "Kinanti",
    "areaManager": "Lian Rush",
    "areaManagerEmail": "lian.rush@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0394",
    "name": "SABANG KEBON SIRIH",
    "type": "CVS",
    "city": "Jakarta Pusat",
    "address": "Jl. H Agus Salim No. 54 Kebon Sirih Menteng Jakarta Pusat",
    "lat": -6.18666,
    "lng": 106.825,
    "latitude": -6.18666,
    "longitude": 106.825,
    "email": "store.sabangkebonsirih@familymartindonesia.com",
    "storePhone": "081190031248",
    "storeHead": "Anggi Prawesti",
    "areaManager": "Rahmat Nopriansyah",
    "areaManagerEmail": "rahmat.nopriansyah@familymartindonesia.com",
    "regionalManager": "Ceacillia Rica Ekawati",
    "regionalManagerEmail": "cecillia.ekawati@familymartindonesia.com"
  },
  {
    "code": "0395",
    "name": "METLAND PURI CIPONDOH",
    "type": "CVS",
    "city": "Tangerang",
    "address": "Jl. Puri Utama, RT. 004/RW. 008, Petir, Cipondoh Tangerang Banten",
    "lat": -6.19425,
    "lng": 106.70935,
    "latitude": -6.19425,
    "longitude": 106.70935,
    "email": "store.metlandpuri@familymartindonesia.com",
    "storePhone": "081190035763",
    "storeHead": "Bayu Aji Putra",
    "areaManager": "Ahmad Subhan Maulana",
    "areaManagerEmail": "ahmad.maulana@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0397",
    "name": "SENTRAL SENAYAN 3",
    "type": "Office Booth",
    "city": "Jakarta Selatan",
    "address": "Unit No. 301K GF Sentral Senayan III Jl. Asia Afrika No.8 Gelora Bung Karno-Senayan Jakarta Pusat",
    "lat": -6.22704,
    "lng": 106.79906,
    "latitude": -6.22704,
    "longitude": 106.79906,
    "email": "store.sentralsenayan3@familymartindonesia.com",
    "storePhone": "081190077213",
    "storeHead": "Ananda Natasya Putri",
    "areaManager": "Ardianto Prayogo",
    "areaManagerEmail": "ardianto.prayogo@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0398",
    "name": "BENDUNGAN WALAHAR",
    "type": "CVS",
    "city": "Jakarta Pusat",
    "address": "Jl. Bendungan Walahar No.34 Bendungan Hilir, tanah abang Bendungan Hilir, tanah abang",
    "lat": -6.21707,
    "lng": 106.81236,
    "latitude": -6.21707,
    "longitude": 106.81236,
    "email": "store.bendunganwalahar@familymartindonesia.com",
    "storePhone": "081190073358",
    "storeHead": "Dimas Bagaswara",
    "areaManager": "Demas Ramanda",
    "areaManagerEmail": "demas.ramanda@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0399",
    "name": "BASUKI RAHMAT",
    "type": "CVS",
    "city": "Jakarta Timur",
    "address": "Jl. Jend. Basuki Rachmat Kel, RT.1/RW.6 Pd. bambu Duren Sawit Jakarta timur",
    "lat": -6.22935,
    "lng": 106.89285,
    "latitude": -6.22935,
    "longitude": 106.89285,
    "email": "store.basukirahmat@familymartindonesia.com",
    "storePhone": "081190034845",
    "storeHead": "Junita Rahma Ardifa",
    "areaManager": "Febri Yanti Samsiari",
    "areaManagerEmail": "febri.samsiari@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0400",
    "name": "MERUYUNG DEPOK",
    "type": "CVS",
    "city": "Depok",
    "address": "Jl. Raya Meruyung RT 02/RW 04 Limo Depok Jawa Barat",
    "lat": -6.38172,
    "lng": 106.76924,
    "latitude": -6.38172,
    "longitude": 106.76924,
    "email": "store.meruyungdepok@familymartindonesia.com",
    "storePhone": "081190035764",
    "storeHead": "Muhammad Rizki Ismail",
    "areaManager": "Rhobbyatin Muhlida",
    "areaManagerEmail": "rhobbyatin.muhlida@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0401",
    "name": "MUCHTAR RAYA",
    "type": "CVS",
    "city": "Depok",
    "address": "Jl. Raya Muchtar RT 07 RW 01 Sawangan Baru Sawangan, Depok Jawa Barat",
    "lat": -6.40299,
    "lng": 106.77096,
    "latitude": -6.40299,
    "longitude": 106.77096,
    "email": "store.muchtarraya@familymartindonesia.com",
    "storePhone": "081190035766",
    "storeHead": "Oksha Hidayattullah",
    "areaManager": "Rhobbyatin Muhlida",
    "areaManagerEmail": "rhobbyatin.muhlida@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0403",
    "name": "MERUYA ILLIR",
    "type": "CVS",
    "city": "Jakarta Barat",
    "address": "Jl. Meruya Ilir Raya No.H-1, Meruya Utara Kembangan Jakarta Barat",
    "lat": -6.19736,
    "lng": 106.75322,
    "latitude": -6.19736,
    "longitude": 106.75322,
    "email": "store.meruyaillir@familymartindonesia.com",
    "storePhone": "081190085274",
    "storeHead": "Rafly Eka Saputra",
    "areaManager": "Abdul Khair",
    "areaManagerEmail": "abdul.khair@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0404",
    "name": "TAMAN KOTA",
    "type": "CVS",
    "city": "Jakarta Barat",
    "address": "Jl. Perumahan Taman Kota No. 1 blok E4 Kembangan Jakarta Barat",
    "lat": -6.1606,
    "lng": 106.75587,
    "latitude": -6.1606,
    "longitude": 106.75587,
    "email": "store.tamankota@familymartindonesia.com",
    "storePhone": "081190085169",
    "storeHead": "Fauzan Muhammad Alvizan",
    "areaManager": "Muhamad Ismail",
    "areaManagerEmail": "muhamad.ismail@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0409",
    "name": "AHMAD YANI BYPASS",
    "type": "CVS",
    "city": "Jakarta Timur",
    "address": "Jl. Jenderal Ahmad Yani No.6 6, RT.6/RW.6, Matraman Jakarta Timur",
    "lat": -6.205357557,
    "lng": 106.8734027,
    "latitude": -6.205357557,
    "longitude": 106.8734027,
    "email": "store.ahmadyani@familymartindonesia.com",
    "storePhone": "081181137969",
    "storeHead": "Zakia Amartia",
    "areaManager": "Reza Fitriadi",
    "areaManagerEmail": "reza.fitriadi@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0410",
    "name": "DUREN TIGA RAYA",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Duren Tiga Raya No.44, RT.8/RW.6, Duren Tiga Pancoran, Jakarta Selatan.",
    "lat": -6.25329,
    "lng": 106.83689,
    "latitude": -6.25329,
    "longitude": 106.83689,
    "email": "store.durentigaraya@familymartindonesia.com",
    "storePhone": "081190085170",
    "storeHead": "Muhammad Pathur Rohman",
    "areaManager": "Fatmi Munajatul Inayah",
    "areaManagerEmail": "fatmi.inayah@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0411",
    "name": "CENTRAL PARK APARTEMEN",
    "type": "CVS",
    "city": "Jakarta Barat",
    "address": "Kav, Letjen S. Parman St No.28, RT.8/RW.8, Tanjung Duren, Grogol petamburan, Jakarta Barat",
    "lat": -6.17861,
    "lng": 106.79002,
    "latitude": -6.17861,
    "longitude": 106.79002,
    "email": "store.centralparkapt@familymartindonesia.com",
    "storePhone": "081190035765",
    "storeHead": "Elsa Kharisma Oktaviana",
    "areaManager": "Muhammad Fadil",
    "areaManagerEmail": "muhammad.fadil@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0412",
    "name": "PAHLAWAN REMPOA",
    "type": "CVS",
    "city": "Tangerang Selatan",
    "address": "Jl. Pahlawan No.45, RT.1/RW.7, Rempoa, Ciputat timur, tangerang selatan, Banten",
    "lat": -6.28421,
    "lng": 106.76065,
    "latitude": -6.28421,
    "longitude": 106.76065,
    "email": "store.pahlawanrempoa@familymartindonesia.com",
    "storePhone": "081190085168",
    "storeHead": "Julian Fernanda Algifari",
    "areaManager": "Ima Nur Aisyah",
    "areaManagerEmail": "ima.aisyah@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0413",
    "name": "RA KARTINI BEKASI",
    "type": "CVS",
    "city": "Bekasi",
    "address": "Jl. RA Kartini, RT.004/RW.003, Margahayu Bekasi Timur, Bekasi Jawa Barat",
    "lat": -6.24877,
    "lng": 107.00092,
    "latitude": -6.24877,
    "longitude": 107.00092,
    "email": "store.kartiinibekasi@familymartindonesia.com",
    "storePhone": "081190056918",
    "storeHead": "Muhammad Akbar Ramadhan",
    "areaManager": "Indah Sari Safitry",
    "areaManagerEmail": "indah.safitry@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0414",
    "name": "METLAND TRANSYOGI CILEUNGSI",
    "type": "CVS",
    "city": "Bogor",
    "address": "Ruko Ebony Jl. Metland Transyogi No.3A Cileungsi kidul, cileungsi, bogor Jawa Barat",
    "lat": -6.40436,
    "lng": 106.97652,
    "latitude": -6.40436,
    "longitude": 106.97652,
    "email": "store.metlandcileungsi@familymartindonesia.com",
    "storePhone": "081190055393",
    "storeHead": "Widjri Aji Darmawan",
    "areaManager": "M Rizki Dharma Subagja",
    "areaManagerEmail": "m.subagja@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0415",
    "name": "MAMPANG",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Mampang Prpt. Raya 302 M & 302 N,Duren Tiga Jakarta Selatan",
    "lat": -6.25704,
    "lng": 106.82796,
    "latitude": -6.25704,
    "longitude": 106.82796,
    "email": "store.mampang@familymartindonesia.com",
    "storePhone": "081190085275",
    "storeHead": "Gabe Belmanto Z.Tambunan",
    "areaManager": "Fatmi Munajatul Inayah",
    "areaManagerEmail": "fatmi.inayah@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0416",
    "name": "JOGLO RAYA",
    "type": "CVS",
    "city": "Jakarta Barat",
    "address": "Jl. Joglo Raya No.88, RT.7/RW.3, Joglo, Kembangan Jakarta Barat",
    "lat": -6.21877,
    "lng": 106.75513,
    "latitude": -6.21877,
    "longitude": 106.75513,
    "email": "store.jogloraya@familymartindonesia.com",
    "storePhone": "081190085278",
    "storeHead": "Raditya Ibnu Reza",
    "areaManager": "Aisyah",
    "areaManagerEmail": "aisyah@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0417",
    "name": "KANTIN GRAND INDONESIA WEST MALL",
    "type": "Koperasi",
    "city": "Jakarta Pusat",
    "address": "Grand Indonesia, West Mall LG, Jl. M.H. Thamrin No.1, Kb. Melati, Tanah Abang, Jakarta Pusat",
    "lat": -6.1951,
    "lng": 106.82137,
    "latitude": -6.1951,
    "longitude": 106.82137,
    "email": "store.kantingieastmall@familymartindonesia.com",
    "storePhone": "081181113134",
    "storeHead": "Mutia Maulida",
    "areaManager": "Lian Rush",
    "areaManagerEmail": "lian.rush@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0418",
    "name": "GRAHA HANURATA (KEBON SIRIH)",
    "type": "Office",
    "city": "Jakarta Pusat",
    "address": "Lobby Gedung Hanurata, Jl. Kebon Sirih No.67-69 Kb. Sirih, Kec. Menteng, Kota Jakarta Pusat",
    "lat": -6.18311,
    "lng": 106.82664,
    "latitude": -6.18311,
    "longitude": 106.82664,
    "email": "store.grahahanurata@familymartindonesia.com",
    "storePhone": "081190056920",
    "storeHead": "Nurul Fazriah Septiani",
    "areaManager": "Rahmat Nopriansyah",
    "areaManagerEmail": "rahmat.nopriansyah@familymartindonesia.com",
    "regionalManager": "Ceacillia Rica Ekawati",
    "regionalManagerEmail": "cecillia.ekawati@familymartindonesia.com"
  },
  {
    "code": "0419",
    "name": "PAHLAWAN REVOLUSI 2",
    "type": "CVS",
    "city": "Jakarta Timur",
    "address": "Jl. Pahlawan Revolusi No.18, RT.4/RW.1, Klender Duren Sawit, Jakarta Timur",
    "lat": -6.224567337,
    "lng": 106.8991165,
    "latitude": -6.224567337,
    "longitude": 106.8991165,
    "email": "store.pahlawanrevolusi2@familymartindonesia.com",
    "storePhone": "081190087478",
    "storeHead": "Widia Febriani",
    "areaManager": "M Rizki Dharma Subagja",
    "areaManagerEmail": "m.subagja@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0420",
    "name": "METLAND UJUNG MENTENG",
    "type": "CVS",
    "city": "Jakarta Timur",
    "address": "Ruko Collin No.16 Meison de Wisteria Jl. Hamengkubuono XI, Ujung Menteng, Cakung, Kota Jakarta Timur",
    "lat": -6.18466,
    "lng": 106.9659,
    "latitude": -6.18466,
    "longitude": 106.9659,
    "email": "store.metlandmenteng@familymartindonesia.com",
    "storePhone": "081190073340",
    "storeHead": "Lipin Febriansah",
    "areaManager": "Muhamad Angkih Maulana",
    "areaManagerEmail": "muhamad.maulana@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0421",
    "name": "TCC BATAVIA",
    "type": "Office",
    "city": "Jakarta Pusat",
    "address": "Jl. K.H. Mas Mansyur No.Kav. 126, RT.9/RW.3 Karet Tengsin Tanah Abang, Kota Jakarta Pusat",
    "lat": -6.21115,
    "lng": 106.81664,
    "latitude": -6.21115,
    "longitude": 106.81664,
    "email": "store.tccbatavia@familymartindonesia.com",
    "storePhone": "081190056917",
    "storeHead": "Riana Oktavia",
    "areaManager": "Demas Ramanda",
    "areaManagerEmail": "demas.ramanda@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0422",
    "name": "MERCU BUANA",
    "type": "CVS",
    "city": "Jakarta Barat",
    "address": "Jl. Meruya Selatan No.14A, RT.1/RW.2 Meruya Sel, Kembangan Kota Jakarta Barat",
    "lat": -6.21192,
    "lng": 106.73785,
    "latitude": -6.21192,
    "longitude": 106.73785,
    "email": "store.mercubuana@familymartindonesia.com",
    "storePhone": "081190056919",
    "storeHead": "David Hariansyah",
    "areaManager": "Aisyah",
    "areaManagerEmail": "aisyah@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0423",
    "name": "OTISTA RAYA",
    "type": "CVS",
    "city": "Jakarta Timur",
    "address": "Jl. Otista Raya No.11 40C RT.11/RW.12, Bidara Cina Jatinegara  Jakarta Timur",
    "lat": -6.24355728,
    "lng": 106.869,
    "latitude": -6.24355728,
    "longitude": 106.869,
    "email": "store.otistaraya@familymartindonesia.com",
    "storePhone": "081190087479",
    "storeHead": "Yusuf Adiwinata",
    "areaManager": "Ikhwan Nurfalah",
    "areaManagerEmail": "ikhwan.nurfalah@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0424",
    "name": "RAGUNAN RAYA",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Raya Ragunan No.2B 3, RT.2/RW.5, Jati Padang Pasar Minggu, Kota Jakarta Selatan",
    "lat": -6.28615,
    "lng": 106.83042,
    "latitude": -6.28615,
    "longitude": 106.83042,
    "email": "store.ragunan@familymartindonesia.com",
    "storePhone": "081190073683",
    "storeHead": "Putra Stiawan",
    "areaManager": "Fatmi Munajatul Inayah",
    "areaManagerEmail": "fatmi.inayah@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0425",
    "name": "TAMAN GALAXY",
    "type": "CVS",
    "city": "Bekasi",
    "address": "Jl. Taman Galaxy Raya No.7 RT.001/RW.011 Jaka Setia, Kec. Bekasi Selatan, Bekasi",
    "lat": -6.2539,
    "lng": 106.9688,
    "latitude": -6.2539,
    "longitude": 106.9688,
    "email": "store.tamangalaxy@familymartindonesia.com",
    "storePhone": "081181126763",
    "storeHead": "Selma Apriliani",
    "areaManager": "Indah Sari Safitry",
    "areaManagerEmail": "indah.safitry@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0426",
    "name": "JATIMULYA",
    "type": "CVS",
    "city": "Bekasi",
    "address": "Ruko Rafflesia, Jl. Raya Jatimulya No.13, Jatimulya Kec. Tambun Kab. Bekasi Jawa Barat",
    "lat": -6.26949,
    "lng": 107.0169,
    "latitude": -6.26949,
    "longitude": 107.0169,
    "email": "store.jatimulya@familymartindonesia.com",
    "storePhone": "081190087889",
    "storeHead": "Arif Wahyono",
    "areaManager": "Rheza Fakhrian Sampurno",
    "areaManagerEmail": "rheza.sampurno@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0427",
    "name": "GRAND WISATA",
    "type": "CVS",
    "city": "Bekasi",
    "address": "Ruko, Jl. Festive Garden Jl. Grand Wisata No.83 Lambangsari, Kec. Tambun Sel, Kab. Bekasi Jawa Barat",
    "lat": -6.28017,
    "lng": 107.0447,
    "latitude": -6.28017,
    "longitude": 107.0447,
    "email": "store.grandwisata@familymartindonesia.com",
    "storePhone": "081181126764",
    "storeHead": "Muhamad Akmal Yusro",
    "areaManager": "Rheza Fakhrian Sampurno",
    "areaManagerEmail": "rheza.sampurno@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0428",
    "name": "SPBU PERTAMINA BASUKI RACHMAT",
    "type": "CVS",
    "city": "Jakarta Timur",
    "address": "Jl. Jend. Basuki Rachmat No.64,RT.11/RW.10, Cipinang Besar Sel., Kecamatan Jatinegara, Jakarta Timur",
    "lat": -6.22642,
    "lng": 106.87961,
    "latitude": -6.22642,
    "longitude": 106.87961,
    "email": "store.spbupertaminabasukirahmat@familymartindonesia.com",
    "storePhone": "081190086554",
    "storeHead": "Iyan Azwar",
    "areaManager": "Febri Yanti Samsiari",
    "areaManagerEmail": "febri.samsiari@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0429",
    "name": "RADEN SALEH RAYA",
    "type": "CVS",
    "city": "Jakarta Pusat",
    "address": "Jl. Raden Saleh Raya No.23 RT.3/RW.3, Cikini RT.3/RW.3, Cikini, Kec. Menteng Jakarta Pusat",
    "lat": -6.19141,
    "lng": 106.84291,
    "latitude": -6.19141,
    "longitude": 106.84291,
    "email": "store.radensaleh@familymartindonesia.com",
    "storePhone": "081190073685",
    "storeHead": "Khikmatus Solikha",
    "areaManager": "Taufiq Qurohman",
    "areaManagerEmail": "taufiq.qurohman@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0430",
    "name": "MATRAMAN RAYA",
    "type": "CVS",
    "city": "Jakarta Timur",
    "address": "Jl. Matraman Raya No.28, RT.2/RW.1 Kb. Manggis Kec.Matraman Jakarta Timur",
    "lat": -6.20123,
    "lng": 106.85527,
    "latitude": -6.20123,
    "longitude": 106.85527,
    "email": "store.matramanraya@familymartindonesia.com",
    "storePhone": "081190073684",
    "storeHead": "Auliawati",
    "areaManager": "Taufiq Qurohman",
    "areaManagerEmail": "taufiq.qurohman@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0431",
    "name": "PLAZA FESTIVAL",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Plaza Festival UG -01, Jl. H. R. Rasuna Said No.9 Karet Kuningan, Setiabudi Jakarta Selatan",
    "lat": -6.22086,
    "lng": 106.83274,
    "latitude": -6.22086,
    "longitude": 106.83274,
    "email": "store.plazafestival@familymartindonesia.com",
    "storePhone": "081181125159",
    "storeHead": "Dafa Muhammad Akbar",
    "areaManager": "Doni Ris Rinandar",
    "areaManagerEmail": "doni.rinandar@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0432",
    "name": "ADR TOWER",
    "type": "Office",
    "city": "Jakarta Utara",
    "address": "Jl. Pantai Indah Kapuk Boulevard, RT.6/RW.2, Kamal Muara, Penjaringan, Jakarta Utara, 14470",
    "lat": -6.109130658555687,
    "lng": 106.73797192917591,
    "latitude": -6.109130658555687,
    "longitude": 106.73797192917591,
    "email": "store.adrtower@familymartindonesia.com",
    "storePhone": "081111324350",
    "storeHead": "Risma Santika Putri",
    "areaManager": "Kurnia Romadhoni",
    "areaManagerEmail": "kurnia.romadhoni@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0433",
    "name": "HOS COKROAMINOTO",
    "type": "CVS",
    "city": "Tangerang",
    "address": "Jl. HOS Cokroaminoto No.38 RT.002/RW.006, Sudimara Timur, Kec. Ciledug, Tangerang - Banten",
    "lat": -6.22787,
    "lng": 106.71807,
    "latitude": -6.22787,
    "longitude": 106.71807,
    "email": "store.hoscokroaminoto@familymartindonesia.com",
    "storePhone": "081190074127",
    "storeHead": "Rosi Alviana",
    "areaManager": "Aisyah",
    "areaManagerEmail": "aisyah@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0434",
    "name": "KESEHATAN RAYA",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Kesehatan Raya No.88, RT.4/RW.6, Bintaro, Kec. Pesanggrahan, Jakarta Selatan 12330",
    "lat": -6.2707,
    "lng": 106.75815,
    "latitude": -6.2707,
    "longitude": 106.75815,
    "email": "store.kesehatanraya@familymartindonesia.com",
    "storePhone": "081190029451",
    "storeHead": "Mochamad Irsan Novian",
    "areaManager": "Alvi Naldi",
    "areaManagerEmail": "alvi.naldi@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0435",
    "name": "PONDOK KELAPA RAYA",
    "type": "CVS",
    "city": "Jakarta Timur",
    "address": "Jl. Pd. Kelapa Raya No.1, RT.10/RW.11,  Pd. Kelapa, Kec. Duren Sawit, Kota Jakarta Timur, Jakarta",
    "lat": -6.24397,
    "lng": 106.93465,
    "latitude": -6.24397,
    "longitude": 106.93465,
    "email": "store.pondokkelaparaya@familymartindonesia.com",
    "storePhone": "081181126456",
    "storeHead": "Siti Rumyah",
    "areaManager": "Rheza Fakhrian Sampurno",
    "areaManagerEmail": "rheza.sampurno@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0436",
    "name": "KALIMALANG RAYA",
    "type": "CVS",
    "city": "Jakarta Timur",
    "address": "Jl. Raya Kalimalang No.12g, RT.2/RW.16, Duren Sawit, Jakarta Timur",
    "lat": -6.24778,
    "lng": 106.91474,
    "latitude": -6.24778,
    "longitude": 106.91474,
    "email": "store.kalimalangraya@familymartindonesia.com",
    "storePhone": "081190089802",
    "storeHead": "Adyokumoro Amos Anggitodono",
    "areaManager": "M Rizki Dharma Subagja",
    "areaManagerEmail": "m.subagja@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0438",
    "name": "SAWANGAN RAYA",
    "type": "CVS",
    "city": "Depok",
    "address": "Jl. Raya Sawangan No.11, Rangkapan Jaya Kec. Pancoran Mas, Kota Depok Jawa Barat",
    "lat": -6.394167193,
    "lng": 106.7913004,
    "latitude": -6.394167193,
    "longitude": 106.7913004,
    "email": "store.sawanganraya@familymartindonesia.com",
    "storePhone": "081190073334",
    "storeHead": "Fitri Handayani",
    "areaManager": "Rhobbyatin Muhlida",
    "areaManagerEmail": "rhobbyatin.muhlida@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0439",
    "name": "MOI KELAPA GADING 2",
    "type": "CVS",
    "city": "Jakarta Utara",
    "address": "Kelapa Gading Square Blok F No. D5A & D5B Kelapa Gading Barat, Kelapa Gading Jakarta Utara",
    "lat": -6.1494,
    "lng": 106.89121,
    "latitude": -6.1494,
    "longitude": 106.89121,
    "email": "store.moikelapagading2@familymartindonesia.com",
    "storePhone": "081190061531",
    "storeHead": "Della Mardiyaningsih",
    "areaManager": "Abdul Wahed",
    "areaManagerEmail": "abdul.wahed@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0440",
    "name": "KRAMAT JAYA RAYA",
    "type": "CVS",
    "city": "Jakarta Utara",
    "address": "Jl. Kramat Jaya Raya No.6, RT.9/RW.7, Tugu Utara Kec. Koja, Jakarta Utara",
    "lat": -6.11779,
    "lng": 106.91687,
    "latitude": -6.11779,
    "longitude": 106.91687,
    "email": "store.kramatjayaraya@familymartindonesia.com",
    "storePhone": "081190073359",
    "storeHead": "Lhailatul Fhaizeh",
    "areaManager": "Retno Hayuning Tias",
    "areaManagerEmail": "retno.tias@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0441",
    "name": "DANAU AGUNG 2",
    "type": "CVS",
    "city": "Jakarta Utara",
    "address": "Jl. Danau Agung 2 No.43, Sunter Agung, Kec. Tj. Priok, Jakarta Utara",
    "lat": -6.14494,
    "lng": 106.86172,
    "latitude": -6.14494,
    "longitude": 106.86172,
    "email": "store.danauagung2@familymartindonesia.com",
    "storePhone": "081190074126",
    "storeHead": "Vicky Hardiansyah",
    "areaManager": "Rahmat Widodo",
    "areaManagerEmail": "rahmat.widodo@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0442",
    "name": "AHM PLANT 6 DELTAMAS",
    "type": "Koperasi",
    "city": "Bekasi",
    "address": "Kawasan Industri GIIC,Jl. Dandelion Blok DF No.1 Sukamukti, Kec. Bojongmangu, Kabupaten Bekasi",
    "lat": -6.39927,
    "lng": 107.18916,
    "latitude": -6.39927,
    "longitude": 107.18916,
    "email": "store.ahmplant6@familymartindonesia.com",
    "storePhone": "081190060995",
    "storeHead": "Amar Abdur Rofi",
    "areaManager": "Rani Citra Dewi",
    "areaManagerEmail": "rani.dewi@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0443",
    "name": "JAKSA KEBON SIRIH",
    "type": "CVS",
    "city": "Jakarta Pusat",
    "address": "Jl. Jaksa No. 14 RT 13/02 Kel. Kebon Sirih Menteng Jakarta Pusat",
    "lat": -6.18469,
    "lng": 106.82929,
    "latitude": -6.18469,
    "longitude": 106.82929,
    "email": "store.jaksakebonsirih@familymartindonesia.com",
    "storePhone": "081181139656",
    "storeHead": "Usep Zaenudin",
    "areaManager": "Rahmat Nopriansyah",
    "areaManagerEmail": "rahmat.nopriansyah@familymartindonesia.com",
    "regionalManager": "Ceacillia Rica Ekawati",
    "regionalManagerEmail": "cecillia.ekawati@familymartindonesia.com"
  },
  {
    "code": "0444",
    "name": "CITY RESORT BOULEVARD",
    "type": "CVS",
    "city": "Jakarta Barat",
    "address": "The City Resor Residence Rukan Miami D3-5 Jl. Boulevard Raya, Cengkareng, Jakarta Barat",
    "lat": -6.13634,
    "lng": 106.73154,
    "latitude": -6.13634,
    "longitude": 106.73154,
    "email": "store.cityresortboulevard@familymartindonesia.com",
    "storePhone": "081190060994",
    "storeHead": "Adika Selilo Anugrah Putra",
    "areaManager": "Kurnia Romadhoni",
    "areaManagerEmail": "kurnia.romadhoni@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0445",
    "name": "LENTENG AGUNG RAYA",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Lenteng Agung Raya No.18, Serengseng sawah Jagakarsa, Jakarta Selatan",
    "lat": -6.35207,
    "lng": 106.83255,
    "latitude": -6.35207,
    "longitude": 106.83255,
    "email": "store.lentengagung@familymartindonesia.com",
    "storePhone": "081190061529",
    "storeHead": "Sigit Waluyo Jati",
    "areaManager": "Mochamad Ahmadi",
    "areaManagerEmail": "mochamad.ahmadi@familymartindonesia.com",
    "regionalManager": "Ceacillia Rica Ekawati",
    "regionalManagerEmail": "cecillia.ekawati@familymartindonesia.com"
  },
  {
    "code": "0446",
    "name": "PAKANSARI CIBINONG",
    "type": "CVS",
    "city": "Bogor",
    "address": "Jl. Kol. Edy Yoso Martadipura RT 01 RW 05 Pakansari, Cibinong Pakansari, Cibinong, Bogor Jawa Barat",
    "lat": -6.48596,
    "lng": 106.83564,
    "latitude": -6.48596,
    "longitude": 106.83564,
    "email": "store.pakansaricibinong@familymartindonesia.com",
    "storePhone": "081190061530",
    "storeHead": "Budi Utami",
    "areaManager": "Perdiyansah",
    "areaManagerEmail": "perdiyansah@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0447",
    "name": "RSUD CENGKARENG",
    "type": "CVS",
    "city": "Jakarta Barat",
    "address": "Jl. Gunung Pangrango No.16, Cengkareng Timur Cengkareng, Kota Jakarta Barat",
    "lat": -6.14355,
    "lng": 106.73574,
    "latitude": -6.14355,
    "longitude": 106.73574,
    "email": "store.rsudcengkareng@familymartindonesia.com",
    "storePhone": "081190090965",
    "storeHead": "Mohammad Zaini Abdul Ghoni",
    "areaManager": "Kurnia Romadhoni",
    "areaManagerEmail": "kurnia.romadhoni@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0448",
    "name": "CIBINONG",
    "type": "CVS",
    "city": "Bogor",
    "address": "Jl. Raya Jakarta-Bogor No.1 KM42, Pabuaran Cibinong, Bogor Jawa Barat",
    "lat": -6.469532771,
    "lng": 106.8512666,
    "latitude": -6.469532771,
    "longitude": 106.8512666,
    "email": "store.cibinong@familymartindonesia.com",
    "storePhone": "081190091129",
    "storeHead": "Bayu Septian",
    "areaManager": "Perdiyansah",
    "areaManagerEmail": "perdiyansah@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0449",
    "name": "PORIS PARADISE",
    "type": "CVS",
    "city": "Tangerang",
    "address": "Jl. Gerbang Poris Indah B11/8 Poris Gaga Kec, Batu Cepet, Kota Tangerang Banten",
    "lat": -6.171622944,
    "lng": 106.6836946,
    "latitude": -6.171622944,
    "longitude": 106.6836946,
    "email": "store.porisparadise@familymartindonesia.com",
    "storePhone": "081181140905",
    "storeHead": "Akbar Habinullah",
    "areaManager": "Ahmad Subhan Maulana",
    "areaManagerEmail": "ahmad.maulana@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0450",
    "name": "KRANGGAN RAYA",
    "type": "CVS",
    "city": "Bekasi",
    "address": "Jl. Kranggan Raya, RT.003/RW.008, Jatiraden, Kec. Jatisampurna, Bekasi Jawa Barat",
    "lat": -6.35217,
    "lng": 106.92129,
    "latitude": -6.35217,
    "longitude": 106.92129,
    "email": "store.krangganraya@familymartindonesia.com",
    "storePhone": "081190061528",
    "storeHead": "Bayu Ilham Maulid",
    "areaManager": "M Rizki Dharma Subagja",
    "areaManagerEmail": "m.subagja@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0451",
    "name": "KEPU SELATAN",
    "type": "CVS",
    "city": "Jakarta Pusat",
    "address": "Jl. Kepu Sel. No.45, RT.1/RW.9, Kemayoran Kemayoran, Kota Jakarta Pusat Jakarta",
    "lat": -6.16802,
    "lng": 106.84621,
    "latitude": -6.16802,
    "longitude": 106.84621,
    "email": "store.kepuselatan@familymartindonesia.com",
    "storePhone": "081181140274",
    "storeHead": "Nur Rohmayati",
    "areaManager": "Tri Mulyadi",
    "areaManagerEmail": "tri.mulyadi@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0452",
    "name": "CIKINI RAYA",
    "type": "CVS",
    "city": "Jakarta Pusat",
    "address": "Jl. Pegangsaan Timur No.RT.9, RT.9/RW.4, Cikini, Menteng, Kota Jakarta Pusat, Jakarta",
    "lat": -6.196613043950203,
    "lng": 106.84052259325333,
    "latitude": -6.196613043950203,
    "longitude": 106.84052259325333,
    "email": "store.pegangsaantimurcikini@familymartindonesia.com",
    "storePhone": "081190061527",
    "storeHead": "Yuniar Safitri",
    "areaManager": "Taufiq Qurohman",
    "areaManagerEmail": "taufiq.qurohman@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0453",
    "name": "CINANGKA PAMULANG",
    "type": "CVS",
    "city": "Tangerang Selatan",
    "address": "Jl. Raya Bogor Jkt 35, Pamulang Timur, Pamulang, Tangerang Selatan, Jawa Barat",
    "lat": -6.359686769,
    "lng": 106.7477346,
    "latitude": -6.359686769,
    "longitude": 106.7477346,
    "email": "store.cinangkapamulang@familymartindonesia.com",
    "storePhone": "081181126457",
    "storeHead": "Muhammad Nugraha Adiputra",
    "areaManager": "Rozi Maiza Putra",
    "areaManagerEmail": "rozi.putra@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0454",
    "name": "PEKAYON RAYA",
    "type": "CVS",
    "city": "Bekasi",
    "address": "Jl. Raya Pekayon No.02, RT.007/RW.006, Pekayon Jaya, Kec. Bekasi Sel., Kota Bks, Jawa Barat 17148",
    "lat": -6.26952,
    "lng": 106.9819,
    "latitude": -6.26952,
    "longitude": 106.9819,
    "email": "store.pekayonraya@familymartindonesia.com",
    "storePhone": "081181135559",
    "storeHead": "Anisya Hananda",
    "areaManager": "Rheza Fakhrian Sampurno",
    "areaManagerEmail": "rheza.sampurno@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0455",
    "name": "PALMERAH BARAT",
    "type": "CVS",
    "city": "Jakarta Barat",
    "address": "Jl. Palmerah Barat No.106D 2, RT.2/RW.8, Palmerah, Palmerah, Jakarta Barat, Jakarta",
    "lat": -6.20746,
    "lng": 106.79142,
    "latitude": -6.20746,
    "longitude": 106.79142,
    "email": "store.palmerahbarat@familymartindonesia.com",
    "storePhone": "081190009070",
    "storeHead": "Fani Prihatini",
    "areaManager": "Muhammad Fadil",
    "areaManagerEmail": "muhammad.fadil@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0457",
    "name": "MANGUNJAYA TAMBUN",
    "type": "CVS",
    "city": "Bekasi",
    "address": "Jl. Raya Mangunjaya RT 002/ RW 002, mangunjaya, Tambun selatan, Bekasi, Jawa Barat",
    "lat": -6.25115,
    "lng": 107.05914,
    "latitude": -6.25115,
    "longitude": 107.05914,
    "email": "store.mangunjayatambun@familymartindonesia.com",
    "storePhone": "081181125160",
    "storeHead": "Evy Rahmawati",
    "areaManager": "Indah Sari Safitry",
    "areaManagerEmail": "indah.safitry@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0458",
    "name": "SPBU BP MINANGKABAU",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Minangkabau Barat No.40, Ps. Manggis, Kecamatan Setiabudi, Jakarta Selatan, Jakarta",
    "lat": -6.212529609,
    "lng": 106.8436998,
    "latitude": -6.212529609,
    "longitude": 106.8436998,
    "email": "store.spbuminangkabaru@familymartindonesia.com",
    "storePhone": "081181140275",
    "storeHead": "Juliansah Aditama",
    "areaManager": "Taufiq Qurohman",
    "areaManagerEmail": "taufiq.qurohman@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0459",
    "name": "CUT MUTIA BEKASI",
    "type": "CVS",
    "city": "Bekasi",
    "address": "Jl. Cut mutia Rt 03 / Rw 01, Sepanjang Jaya Kec.Raya Lumbu, Bekasi Jawa Barat",
    "lat": -6.261383636,
    "lng": 106.9985317,
    "latitude": -6.261383636,
    "longitude": 106.9985317,
    "email": "store.cutmutiabekasi@familymartindonesia.com",
    "storePhone": "081190029450",
    "storeHead": "Amellia Eka Risti Hapsari",
    "areaManager": "Indah Sari Safitry",
    "areaManagerEmail": "indah.safitry@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0460",
    "name": "CIPINANG JAYA RAYA",
    "type": "CVS",
    "city": "Jakarta Timur",
    "address": "Jl. Cipinang Jaya Raya Blok F No.70 Cipinang Besar Sel, Kec Jatinegara Jakarta",
    "lat": -6.22074,
    "lng": 106.88609,
    "latitude": -6.22074,
    "longitude": 106.88609,
    "email": "store.cipinangjayaraya@familymartindonesia.com",
    "storePhone": "081190009072",
    "storeHead": "Kamilia",
    "areaManager": "Febri Yanti Samsiari",
    "areaManagerEmail": "febri.samsiari@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0461",
    "name": "PAS",
    "type": "Office Booth",
    "city": "Bekasi",
    "address": "Jl. Komp. PT. Bakr, RT.001/RW.024 Pejuang,  Kecamatan Medan Satria, Bekasi Jawa Barat",
    "lat": -6.19701,
    "lng": 106.98502,
    "latitude": -6.19701,
    "longitude": 106.98502,
    "email": "store.pascakung@familymartindonesia.com",
    "storePhone": "081190061532",
    "storeHead": "Alfian Gilang Januar",
    "areaManager": "Muhamad Angkih Maulana",
    "areaManagerEmail": "muhamad.maulana@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0462",
    "name": "DR RATNA BEKASI",
    "type": "CVS",
    "city": "Bekasi",
    "address": "Jl. Dr. Ratna No.80A, RT.002/RW.001 Jatibening, Kec. Pd. Gede, Kota Bekasi Jawa Barat",
    "lat": -6.27109,
    "lng": 106.95096,
    "latitude": -6.27109,
    "longitude": 106.95096,
    "email": "store.drratnabekasi@familymartindonesia.com",
    "storePhone": "081190009071",
    "storeHead": "Muhammad Firdaus Meidhany",
    "areaManager": "Rheza Fakhrian Sampurno",
    "areaManagerEmail": "rheza.sampurno@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0463",
    "name": "KEMAKMURAN RAYA",
    "type": "CVS",
    "city": "Depok",
    "address": "Jl. Kemakmuran Raya No.43 Mekar Jaya Kec. Sukmajaya, Kota Depok Jawa Barat",
    "lat": -6.398152938,
    "lng": 106.8365398,
    "latitude": -6.398152938,
    "longitude": 106.8365398,
    "email": "store.kemakmuranraya@familymartindonesia.com",
    "storePhone": "081181140904",
    "storeHead": "Kiki Rosati",
    "areaManager": "David Nurrahman",
    "areaManagerEmail": "david.nurrahman@familymartindonesia.com",
    "regionalManager": "Ceacillia Rica Ekawati",
    "regionalManagerEmail": "cecillia.ekawati@familymartindonesia.com"
  },
  {
    "code": "0464",
    "name": "SUMUR BATU RAYA",
    "type": "CVS",
    "city": "Jakarta Pusat",
    "address": "Jl. Sumur Batu Raya No.45, RT.16/RW.2, Sumur Batu, Kec. Kemayoran, Kota Jakarta Pusat, Jakarta",
    "lat": -6.15963,
    "lng": 106.86714,
    "latitude": -6.15963,
    "longitude": 106.86714,
    "email": "store.sumurbatu@familymartindonesia.com",
    "storePhone": "081181113930",
    "storeHead": "Tengku Muhamad Akbar",
    "areaManager": "Nuryaman",
    "areaManagerEmail": "nuryaman@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0465",
    "name": "AKSES UI KELAPA DUA",
    "type": "CVS",
    "city": "Depok",
    "address": "Jl. Akses UI No.6, RW.1, Tugu, Kec. Cimanggis Kota Depok",
    "lat": -6.354307474,
    "lng": 106.8366964,
    "latitude": -6.354307474,
    "longitude": 106.8366964,
    "email": "store.uikelapadua@familymartindonesia.com",
    "storePhone": "081181137967",
    "storeHead": "Muhammad Arbiansyah",
    "areaManager": "Mochamad Ahmadi",
    "areaManagerEmail": "mochamad.ahmadi@familymartindonesia.com",
    "regionalManager": "Ceacillia Rica Ekawati",
    "regionalManagerEmail": "cecillia.ekawati@familymartindonesia.com"
  },
  {
    "code": "0466",
    "name": "PUSPITEK RAYA",
    "type": "CVS",
    "city": "Tangerang Selatan",
    "address": "Jl. Raya Puspitek, Muncul, Kec. Setu Kota Tangerang Selatan",
    "lat": -6.34689,
    "lng": 106.69375,
    "latitude": -6.34689,
    "longitude": 106.69375,
    "email": "store.puspitek@familymartindonesia.com",
    "storePhone": "081181143150",
    "storeHead": "Hari Ridwan",
    "areaManager": "Rozi Maiza Putra",
    "areaManagerEmail": "rozi.putra@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0468",
    "name": "SULTAN ISKANDAR MUDA",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Sultan Iskandar Muda No.79 RT.3/RW.5, Kby. Lama Sel., Kec. Kby. Lama Jakarta Selatan, Jakarta",
    "lat": -6.25509,
    "lng": 106.78192,
    "latitude": -6.25509,
    "longitude": 106.78192,
    "email": "store.sultaniskandarmuda@familymartindonesia.com",
    "storePhone": "081181125161",
    "storeHead": "Ari Kusuma",
    "areaManager": "Amir Ashari",
    "areaManagerEmail": "amir.ashari@familymartindonesia.com",
    "regionalManager": "Muhammad Esa Mulya Nugraha",
    "regionalManagerEmail": "esa.nugraha@familymartindonesia.com"
  },
  {
    "code": "0469",
    "name": "CIATER RAYA",
    "type": "CVS",
    "city": "Tangerang Selatan",
    "address": "Ruko victory Jl. Ciater Raya, RT.5/RW.7, Ciater Kec. Serpong, Kota Tangerang Selatan, Banten",
    "lat": -6.314218182,
    "lng": 106.6971867,
    "latitude": -6.314218182,
    "longitude": 106.6971867,
    "email": "store.ciaterraya@familymartindonesia.com",
    "storePhone": "081181137968",
    "storeHead": "Aldi Rozani",
    "areaManager": "Rozi Maiza Putra",
    "areaManagerEmail": "rozi.putra@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0470",
    "name": "KYAI MAJA",
    "type": "FamiSuper",
    "city": "Jakarta Selatan",
    "address": "Jl. Kyai Maja No.35, RT.12/RW.2, Gunung, Kec. Kby. Baru, Kota Jakarta Selatan, Jakarta",
    "lat": -6.24065,
    "lng": 106.78862,
    "latitude": -6.24065,
    "longitude": 106.78862,
    "email": "store.kyaimaja@familymartindonesia.com",
    "storePhone": "081181113135",
    "storeHead": "Novi Priyanti",
    "areaManager": "Satrio Handoyo",
    "areaManagerEmail": "satrio.handoyo@familymartindonesia.com",
    "regionalManager": "Sariyo, SS",
    "regionalManagerEmail": "sariyo@familymartindonesia.com"
  },
  {
    "code": "0471",
    "name": "KS TUBUN",
    "type": "CVS",
    "city": "Jakarta Barat",
    "address": "Jl. K.S. Tubun No.78, RT.1/RW.1, Slipi, Kec. Palmerah, Jakarta Barat 11410",
    "lat": -6.19302,
    "lng": 106.80559,
    "latitude": -6.19302,
    "longitude": 106.80559,
    "email": "store.kstubun@familymartindonesia.com",
    "storePhone": "081114404866",
    "storeHead": "Faradhiba Hafizah",
    "areaManager": "Abdul Khair",
    "areaManagerEmail": "abdul.khair@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0472",
    "name": "PERMATA BUANA 2",
    "type": "CVS",
    "city": "Jakarta Barat",
    "address": "Jl. Kembangan Utama Blok E6 No. 31, Kembangan, Jakarta Barat, Jakarta, 11610",
    "lat": -6.18009,
    "lng": 106.74248,
    "latitude": -6.18009,
    "longitude": 106.74248,
    "email": "store.permatabuana2@familymartindonesia.com",
    "storePhone": "081190091326",
    "storeHead": "Marhasan",
    "areaManager": "Muhamad Ismail",
    "areaManagerEmail": "muhamad.ismail@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0473",
    "name": "TAMAN MAKAM PAHLAWAN TARUNA",
    "type": "CVS",
    "city": "Tangerang",
    "address": "Jl. Taman Makam Pahlawan Taruna RT.006/RW.011, Sukasari, Tangerang Banten",
    "lat": -6.183217098626655,
    "lng": 106.6382142752832,
    "latitude": -6.183217098626655,
    "longitude": 106.6382142752832,
    "email": "store.tamanmakampahlawan@familymartindonesia.com",
    "storePhone": "081190091325",
    "storeHead": "Salsabillah",
    "areaManager": "Ahmad Subhan Maulana",
    "areaManagerEmail": "ahmad.maulana@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0474",
    "name": "CITRA GARDEN 2",
    "type": "CVS",
    "city": "Jakarta Barat",
    "address": "Jl. Komplek Perumahan Citra Garden 2 Blok G10 No, 1A,1B, 1C Pegadungan, Kalideres, Jakarta Barat",
    "lat": -6.14258,
    "lng": 106.70694,
    "latitude": -6.14258,
    "longitude": 106.70694,
    "email": "store.citragarden2@familymartindonesia.com",
    "storePhone": "081119712942",
    "storeHead": "Dani Ramdani",
    "areaManager": "Iqbal Muflih",
    "areaManagerEmail": "iqbal.muflih@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0475",
    "name": "MOI KELAPA GADING",
    "type": "CVS",
    "city": "Jakarta Utara",
    "address": "Ruko Italian B60-61, Mall Of Indonesia, RT.18/RW.8, W Kelapa Gading, Jakarta Utara",
    "lat": -6.151145947,
    "lng": 106.8903148,
    "latitude": -6.151145947,
    "longitude": 106.8903148,
    "email": "store.moikelapagading@familymartindonesia.com",
    "storePhone": "081181494376",
    "storeHead": "Alda Septiandani",
    "areaManager": "Abdul Wahed",
    "areaManagerEmail": "abdul.wahed@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0476",
    "name": "NUSANTARA RAYA PERUMNAS",
    "type": "CVS",
    "city": "Bekasi",
    "address": "Jl. Nusantara Raya No.26, Aren Jaya Kec. Bekasi Timur, Kota Bekasi Jawa Barat",
    "lat": -6.24278,
    "lng": 107.03514,
    "latitude": -6.24278,
    "longitude": 107.03514,
    "email": "store.nusantaraperumnas@familymartindonesia.com",
    "storePhone": "081119712208",
    "storeHead": "Diki Saputra",
    "areaManager": "Indah Sari Safitry",
    "areaManagerEmail": "indah.safitry@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0477",
    "name": "KARTINI DEPOK",
    "type": "CVS",
    "city": "Depok",
    "address": "Jl. Kartini, Depok Kec. Pancoran Mas, Kota Depok Jawa Barat",
    "lat": -6.40187,
    "lng": 106.81882,
    "latitude": -6.40187,
    "longitude": 106.81882,
    "email": "store.kartinidepok@familymartindonesia.com",
    "storePhone": "081181113929",
    "storeHead": "Rizky Firmansah",
    "areaManager": "David Nurrahman",
    "areaManagerEmail": "david.nurrahman@familymartindonesia.com",
    "regionalManager": "Ceacillia Rica Ekawati",
    "regionalManagerEmail": "cecillia.ekawati@familymartindonesia.com"
  },
  {
    "code": "0478",
    "name": "HANKAM RAYA",
    "type": "CVS",
    "city": "Bekasi",
    "address": "Jl. Hankam Raya No.180, Jatirahayu Kec. Pd Melati, Bekasi Jawa Barat",
    "lat": -6.29695,
    "lng": 106.92214,
    "latitude": -6.29695,
    "longitude": 106.92214,
    "email": "store.hankamraya@familymartindonesia.com",
    "storePhone": "081119712941",
    "storeHead": "Faiz Azzahra",
    "areaManager": "M Rizki Dharma Subagja",
    "areaManagerEmail": "m.subagja@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0479",
    "name": "PULO GEBANG RAYA",
    "type": "CVS",
    "city": "Jakarta Timur",
    "address": "Jl. Raya Pulo Gebang No.45, RT.1/RW.4, Pulo Gebang, Kec. Cakung, Kota Jakarta Timur, Jakarta, 13950",
    "lat": -6.201041476,
    "lng": 106.9557657,
    "latitude": -6.201041476,
    "longitude": 106.9557657,
    "email": "store.pulogebangraya@familymartindonesia.com",
    "storePhone": "081119735145",
    "storeHead": "Ananda Michelle",
    "areaManager": "Muhamad Angkih Maulana",
    "areaManagerEmail": "muhamad.maulana@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0480",
    "name": "DAIKIN INDUSTRIES INDONESIA",
    "type": "Office",
    "city": "Bekasi",
    "address": "PT. Daikin Industries Indonesia, Pasirranji, Cikarang Tengah, Bekasi, Jawa Barat, 17530",
    "lat": -6.35974153,
    "lng": 107.2041334,
    "latitude": -6.35974153,
    "longitude": 107.2041334,
    "email": "store.daikinindonesia@familymartindonesia.com",
    "storePhone": "081119712207",
    "storeHead": "Rizki Dwi Susanto",
    "areaManager": "Rani Citra Dewi",
    "areaManagerEmail": "rani.dewi@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0481",
    "name": "GADOG CIAWI RAYA",
    "type": "CVS",
    "city": "Bogor",
    "address": "Jl. Raya Ciawi - Cianjur RT.01/RW.02, Pandansari, Kec. Ciawi, Kabupaten Bogor, Jawa Barat, 16720",
    "lat": -6.654911411,
    "lng": 106.8611853,
    "latitude": -6.654911411,
    "longitude": 106.8611853,
    "email": "store.gadogciawi@familymartindonesia.com",
    "storePhone": "081181119664",
    "storeHead": "Asep Abdul Jabar",
    "areaManager": "Yudi Lesmana",
    "areaManagerEmail": "yudi.lesmana@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0482",
    "name": "REST AREA KM 43 A",
    "type": "CVS",
    "city": "Tangerang",
    "address": "Jalan Tol Jakarta-Merak KM. 43, Pabuaran, Jayanti, Sukamurni, Kec. Balaraja, Kab. Tangerang, Banten 15610 Jakarta Selatan",
    "lat": -6.194001956,
    "lng": 106.4249403,
    "latitude": -6.194001956,
    "longitude": 106.4249403,
    "email": "store.km43@familymartindonesia.com",
    "storePhone": "081119805338",
    "storeHead": "Lina Karlina Vebrianti",
    "areaManager": "Hikmatullah",
    "areaManagerEmail": "hikmatullah@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0483",
    "name": "KARANG TENGAH",
    "type": "CVS",
    "city": "Tangerang",
    "address": "Jl. Raden Saleh No.07, RT.001/RW.005 Karang Mulya, Karang Tengah, Tangerang, Banten, 15157",
    "lat": -6.203520739,
    "lng": 106.7175595,
    "latitude": -6.203520739,
    "longitude": 106.7175595,
    "email": "store.karangtengah@familymartindonesia.com",
    "storePhone": "081181117151",
    "storeHead": "Muhammad Aripin",
    "areaManager": "Aisyah",
    "areaManagerEmail": "aisyah@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0484",
    "name": "CIOMAS",
    "type": "CVS",
    "city": "Bogor",
    "address": "Jl. Aria Surialaga, RT.02/RW.02, Pasirkuda Kec. Bogor Bar., Kota Bogor Jawa Barat",
    "lat": -6.600798738,
    "lng": 106.7795808,
    "latitude": -6.600798738,
    "longitude": 106.7795808,
    "email": "store.ciomas@familymartindonesia.com",
    "storePhone": "081181117152",
    "storeHead": "Agung Supriyatna",
    "areaManager": "Yudi Lesmana",
    "areaManagerEmail": "yudi.lesmana@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0485",
    "name": "DUTA HARAPAN",
    "type": "CVS",
    "city": "Bekasi",
    "address": "Jl. Duta Boulevard Barat, Kav Blok E 43 Harapan Baru, Kec. Bekasi Utara, Bekasi Jawa Barat",
    "lat": -6.212410233,
    "lng": 107.0213742,
    "latitude": -6.212410233,
    "longitude": 107.0213742,
    "email": "store.dutaharapan@familymartindonesia.com",
    "storePhone": "081119781987",
    "storeHead": "Raffa Mogi Kurniawan",
    "areaManager": "Indah Sari Safitry",
    "areaManagerEmail": "indah.safitry@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0486",
    "name": "CITRA GARDEN 8",
    "type": "CVS",
    "city": "Jakarta Barat",
    "address": "Citra 8, Ruko The Garden 2A J02/No.2-3,  Jl. Sunset Avenue, Pegadungan, Kalideres, Jakarta Barat",
    "lat": -6.124294601,
    "lng": 106.6928827,
    "latitude": -6.124294601,
    "longitude": 106.6928827,
    "email": "store.citragarden8@familymartindonesia.com",
    "storePhone": "081119745941",
    "storeHead": "Yupita Sari",
    "areaManager": "Iqbal Muflih",
    "areaManagerEmail": "iqbal.muflih@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0487",
    "name": "FATMAWATI RAYA 2",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. RS. Fatmawati Raya No.31, RT.1/RW.3  Gandaria Selatan, Cilandak, Jakarta Selatan",
    "lat": -6.270389353,
    "lng": 106.7972783,
    "latitude": -6.270389353,
    "longitude": 106.7972783,
    "email": "store.rsfatmawatiraya@familymartindonesia.com",
    "storePhone": "081119745950",
    "storeHead": "Nur Aprilia",
    "areaManager": "Rhobbyatin Muhlida",
    "areaManagerEmail": "rhobbyatin.muhlida@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0488",
    "name": "PONDOK UNGU CANDRABAGA",
    "type": "KIOS",
    "city": "Bekasi",
    "address": "Ruko Candrabaga AP-9/70, Bahagia Kec. Babelan, Kabupaten Bekasi Jawa Barat",
    "lat": -6.186797091,
    "lng": 107.0083917,
    "latitude": -6.186797091,
    "longitude": 107.0083917,
    "email": "store.pondokungucandrabaga@familymartindonesia.com",
    "storePhone": "081181493386",
    "storeHead": "Ficry Surahman",
    "areaManager": "Muhamad Angkih Maulana",
    "areaManagerEmail": "muhamad.maulana@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0489",
    "name": "VILLA MELATI MAS RAYA",
    "type": "CVS",
    "city": "Tangerang Selatan",
    "address": "Jl. Villa Melati Mas Raya blok C-1/6, Jelupang Kec. Serpong Utara, Kota Tangerang Selatan Banten",
    "lat": -6.268510303,
    "lng": 106.6590461,
    "latitude": -6.268510303,
    "longitude": 106.6590461,
    "email": "store.villamelatimas@familymartindonesia.com",
    "storePhone": "081119807131",
    "storeHead": "Muhammad Raihan Hidayat",
    "areaManager": "Vindia Wulandari",
    "areaManagerEmail": "vindia.wulandari@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0490",
    "name": "PENGGILINGAN RAYA",
    "type": "CVS",
    "city": "Jakarta Timur",
    "address": "Jl. Raya Penggilingan No. 11 Penggilingan Kec. Cakung, Kota Jakarta Timur",
    "lat": -6.203060879,
    "lng": 106.9352905,
    "latitude": -6.203060879,
    "longitude": 106.9352905,
    "email": "store.penggilinganraya@familymartindonesia.com",
    "storePhone": "081119781985",
    "storeHead": "Abdul Rozak",
    "areaManager": "Arha Charisma Susila",
    "areaManagerEmail": "arha.susila@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0491",
    "name": "BUARAN RAYA",
    "type": "CVS",
    "city": "Jakarta Timur",
    "address": "Jl. Buaran Raya No.60, Klender, Kec. Duren Sawit,  Jakarta Timur 1347",
    "lat": -6.220518965680198,
    "lng": 106.9188624943148,
    "latitude": -6.220518965680198,
    "longitude": 106.9188624943148,
    "email": "store.buaranraya@familymartindonesia.com",
    "storePhone": "081181446782",
    "storeHead": "",
    "areaManager": "M Rizki Dharma Subagja",
    "areaManagerEmail": "m.subagja@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0492",
    "name": "BERINGIN RAYA",
    "type": "CVS",
    "city": "Tangerang",
    "address": "Jl. Beringin Raya No.2, Nusa Jaya Karawaci, Tangerang, Banten",
    "lat": -6.19699267,
    "lng": 106.6148366,
    "latitude": -6.19699267,
    "longitude": 106.6148366,
    "email": "store.beringinraya@familymartindonesia.com",
    "storePhone": "081119730730",
    "storeHead": "Fiqri Ikhsan Nugraha",
    "areaManager": "Muhammad Arif Ikhsandi",
    "areaManagerEmail": "muhammad.ikhsandi@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0493",
    "name": "SATU MARET",
    "type": "CVS",
    "city": "Jakarta Barat",
    "address": "Jl. Satu Maret No.08 Pegadungan Kalideres, Jakarta Barat Jakarta",
    "lat": -6.132980432,
    "lng": 106.7030489,
    "latitude": -6.132980432,
    "longitude": 106.7030489,
    "email": "store.satumaret@familymartindonesia.com",
    "storePhone": "081119807132",
    "storeHead": "Andi Rahmadin",
    "areaManager": "Iqbal Muflih",
    "areaManagerEmail": "iqbal.muflih@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0494",
    "name": "ADM KAP 2 KARAWANG",
    "type": "Koperasi",
    "city": "Karawang",
    "address": "Jl. Surya Pratama, Kutanegara Kec. Ciampel, Karawang, Jawa Barat",
    "lat": -6.4163585069334035,
    "lng": 107.33096785994304,
    "latitude": -6.4163585069334035,
    "longitude": 107.33096785994304,
    "email": "store.admkap2@familymartindonesia.com",
    "storePhone": "081119781986",
    "storeHead": "Anam",
    "areaManager": "Rahmat Widodo",
    "areaManagerEmail": "rahmat.widodo@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0495",
    "name": "BOULEVARD GRAHA RAYA",
    "type": "CVS",
    "city": "Tangerang Selatan",
    "address": "Jl. Boulevard Graha Raya Blok N1 No.29 Paku Jaya, Kec. Serpong Utara, Tangerang Selatan Banten",
    "lat": -6.245328041,
    "lng": 106.6716965,
    "latitude": -6.245328041,
    "longitude": 106.6716965,
    "email": "store.boulevardraya@familymartindonesia.com",
    "storePhone": "081119721167",
    "storeHead": "Regita Della Putri",
    "areaManager": "Ahmad Subhan Maulana",
    "areaManagerEmail": "ahmad.maulana@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0496",
    "name": "PRABU KIAN SANTANG PERIUK TGR",
    "type": "CVS",
    "city": "Banten",
    "address": "Jl. Prabu Kian Santang No.128 Periuk, Kec. Periuk, Kota Periuk Banten",
    "lat": -6.169952949,
    "lng": 106.6004341,
    "latitude": -6.169952949,
    "longitude": 106.6004341,
    "email": "store.prabukiansantang@familymartindonesia.com",
    "storePhone": "081119727634",
    "storeHead": "Muharman Adi Saputra",
    "areaManager": "Muhammad Arif Ikhsandi",
    "areaManagerEmail": "muhammad.ikhsandi@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0497",
    "name": "TEBET TIMUR DALAM RAYA",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Tebet Timur Dalam Raya No.79 Tebet Timur Tebet Timur Kec. Tebet, Jakarta Selatan Jakarta",
    "lat": -6.236386135,
    "lng": 106.8568377,
    "latitude": -6.236386135,
    "longitude": 106.8568377,
    "email": "store.tebettimurdalamraya@familymartindonesia.com",
    "storePhone": "081119730732",
    "storeHead": "Muhammad Fatih Izzih",
    "areaManager": "Ikhwan Nurfalah",
    "areaManagerEmail": "ikhwan.nurfalah@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0498",
    "name": "PROKLAMASI RAYA",
    "type": "CVS",
    "city": "Depok",
    "address": "Jl. Proklamasi Ruko Blok D NO.11-13, Abadijaya Kec. Sukmajaya, Kota Depok - Jawa Barat",
    "lat": -6.390663586,
    "lng": 106.8513186,
    "latitude": -6.390663586,
    "longitude": 106.8513186,
    "email": "store.proklamasiraya@familymartindonesia.com",
    "storePhone": "081119760064",
    "storeHead": "Tri Utari",
    "areaManager": "David Nurrahman",
    "areaManagerEmail": "david.nurrahman@familymartindonesia.com",
    "regionalManager": "Ceacillia Rica Ekawati",
    "regionalManagerEmail": "cecillia.ekawati@familymartindonesia.com"
  },
  {
    "code": "0499",
    "name": "TANJUNG DUREN 2",
    "type": "CVS",
    "city": "Jakarta Barat",
    "address": "Jl. Tanjung Duren Raya Blok N Kav No 359 B-C, Tj. Duren Utara, Grogol petamburan, Jakarta Barat, Jakarta, 11470",
    "lat": -6.1736743,
    "lng": 106.7835801,
    "latitude": -6.1736743,
    "longitude": 106.7835801,
    "email": "store.tanjungduren2@familymartindonesia.com",
    "storePhone": "081119727630",
    "storeHead": "Tuswan",
    "areaManager": "Muhammad Fadil",
    "areaManagerEmail": "muhammad.fadil@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0500",
    "name": "KENCANA LOKA",
    "type": "CVS",
    "city": "Tangerang Selatan",
    "address": "Jl. Wana Kencana Blok I 5 No 26, Ciater, Kec. Serpong, Kota Tangerang Selatan, Banten, 15310",
    "lat": -6.319572466,
    "lng": 106.6881297,
    "latitude": -6.319572466,
    "longitude": 106.6881297,
    "email": "store.kencanaloka@familymartindonesia.com",
    "storePhone": "081119782601",
    "storeHead": "Wahyu Dimas Subakti",
    "areaManager": "Rozi Maiza Putra",
    "areaManagerEmail": "rozi.putra@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0501",
    "name": "PERJUANGAN KB. JERUK",
    "type": "CVS",
    "city": "Jakarta Barat",
    "address": "Jl. Perjuangan No.31-32, RT.7/RW.2, Kel, Kec. Kb. Jeruk, Jakarta Barat, Jakarta, 11530",
    "lat": -6.192677119,
    "lng": 106.7624775,
    "latitude": -6.192677119,
    "longitude": 106.7624775,
    "email": "store.perjuangankbjeruk@familymartindonesia.com",
    "storePhone": "081119782598",
    "storeHead": "Nabilla",
    "areaManager": "Abdul Khair",
    "areaManagerEmail": "abdul.khair@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0502",
    "name": "LAKSAMANA MALAHAYATI",
    "type": "CVS",
    "city": "Jakarta Timur",
    "address": "Jl. Laksamana Malahayati C Blok C No.06 RT.2/RW.13, Cipinang Muara, Kec. Jatinegara, Jakarta Timur, Jakarta, 13420",
    "lat": -6.239167619,
    "lng": 106.8905655,
    "latitude": -6.239167619,
    "longitude": 106.8905655,
    "email": "store.radenmalahayati@familymartindonesia.com",
    "storePhone": "081119734574",
    "storeHead": "Hilyatus Saadah",
    "areaManager": "Febri Yanti Samsiari",
    "areaManagerEmail": "febri.samsiari@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0503",
    "name": "KELAPA GADING BOULEVARD TIMUR",
    "type": "CVS",
    "city": "Jakarta Utara",
    "address": "Jl. Boulevard Raya Kel No.10-11 Blok J4 Kelapa Gading Timur, Kec. Kelapa Gading Jakarta Utara, Jakarta",
    "lat": -6.170163186,
    "lng": 106.89958,
    "latitude": -6.170163186,
    "longitude": 106.89958,
    "email": "store.kelapagadingboulevardtimur@familymartindonesia.com",
    "storePhone": "081119782597",
    "storeHead": "Nadia",
    "areaManager": "Abdul Wahed",
    "areaManagerEmail": "abdul.wahed@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0504",
    "name": "SEMANGKA KOJA",
    "type": "CVS",
    "city": "Jakarta Utara",
    "address": "Jl. Semangka No.32 RT 001 RW 010, Lagoa, Koja, Jakarta Utara, Jakarta",
    "lat": -6.116028114,
    "lng": 106.9126399,
    "latitude": -6.116028114,
    "longitude": 106.9126399,
    "email": "store.semangkakoja@familymartindonesia.com",
    "storePhone": "081119734581",
    "storeHead": "Muhamad Nurhadi Prayogo",
    "areaManager": "Retno Hayuning Tias",
    "areaManagerEmail": "retno.tias@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0505",
    "name": "PANDU RAYA",
    "type": "CVS",
    "city": "Bogor",
    "address": "Jl. Pandu Raya No.113, RT.02/RW.16 Tegal Gundil,  Bogor Utara - Jawa Barat",
    "lat": -6.587329057,
    "lng": 106.8165201,
    "latitude": -6.587329057,
    "longitude": 106.8165201,
    "email": "store.panduraya@familymartindonesia.com",
    "storePhone": "081119745954",
    "storeHead": "Bellia Febriani",
    "areaManager": "Yudi Lesmana",
    "areaManagerEmail": "yudi.lesmana@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0506",
    "name": "GRAND DEPOK CITY 1",
    "type": "CVS",
    "city": "Depok",
    "address": "Cluster Verbena, Pertokoan Blok G No.9-10 Tirtajaya, Sukmajaya, Depok Jawa Barat",
    "lat": -6.413968282,
    "lng": 106.8211155,
    "latitude": -6.413968282,
    "longitude": 106.8211155,
    "email": "store.granddepokcity@familymartindonesia.com",
    "storePhone": "081181454592",
    "storeHead": "Fikri Jamhari Gusti",
    "areaManager": "David Nurrahman",
    "areaManagerEmail": "david.nurrahman@familymartindonesia.com",
    "regionalManager": "Ceacillia Rica Ekawati",
    "regionalManagerEmail": "cecillia.ekawati@familymartindonesia.com"
  },
  {
    "code": "0507",
    "name": "KEBON KACANG",
    "type": "CVS",
    "city": "Jakarta Pusat",
    "address": "Jl. Kebon Kacang No.9A-B RT 005 RW 004 Kebon Kacang, Tanah Abang, Jakarta Pusat",
    "lat": -6.192518674,
    "lng": 106.8208014,
    "latitude": -6.192518674,
    "longitude": 106.8208014,
    "email": "store.kebonkacang@familymartindonesia.com",
    "storePhone": "081119730731",
    "storeHead": "Salsabila Kusuma",
    "areaManager": "Lian Rush",
    "areaManagerEmail": "lian.rush@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0508",
    "name": "CIPAYUNG RAYA",
    "type": "CVS",
    "city": "Jakarta Timur",
    "address": "Jl. Cipayung Raya Kav. Blok 1, RT 005/RW 008 Cipayung, Jakarta Timur",
    "lat": -6.332988026,
    "lng": 106.8916653,
    "latitude": -6.332988026,
    "longitude": 106.8916653,
    "email": "store.cipayungraya@familymartindonesia.com",
    "storePhone": "081119745717",
    "storeHead": "Evi Lutfiyani",
    "areaManager": "Reinaldi",
    "areaManagerEmail": "reinaldi@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0510",
    "name": "NUSANTARA RAYA DEPOK",
    "type": "CVS",
    "city": "Depok",
    "address": "Jl. Nusantara Raya No.154, RT 004/RW 005 Kec. Beji, Depok, Jawa Barat",
    "lat": -6.383404513,
    "lng": 106.8141853,
    "latitude": -6.383404513,
    "longitude": 106.8141853,
    "email": "store.nusantararayabeji@familymartindonesia.com",
    "storePhone": "081119805345",
    "storeHead": "Paradisa",
    "areaManager": "David Nurrahman",
    "areaManagerEmail": "david.nurrahman@familymartindonesia.com",
    "regionalManager": "Ceacillia Rica Ekawati",
    "regionalManagerEmail": "cecillia.ekawati@familymartindonesia.com"
  },
  {
    "code": "0511",
    "name": "CIBUNGBULANG RAYA",
    "type": "CVS",
    "city": "Bogor",
    "address": "Jl. Raya Cibungbulang No.20, Cibatok 1 Kec. Cibungbulang, Bogor Jawa Barat",
    "lat": -6.574771012,
    "lng": 106.6619395,
    "latitude": -6.574771012,
    "longitude": 106.6619395,
    "email": "store.cibungbulangraya@familymartindonesia.com",
    "storePhone": "081119731314",
    "storeHead": "Hamka Nopiansyah",
    "areaManager": "Perdiyansah",
    "areaManagerEmail": "perdiyansah@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0512",
    "name": "ELANG LAUT PIK",
    "type": "CVS",
    "city": "Jakarta Utara",
    "address": "Ruko Elang Laut Boulevard, Jl. Pantai Indah Selatan Blok C No. 26 & 27 Kamal Muara, Pejaringan Jakarta",
    "lat": -6.123874455,
    "lng": 106.741052,
    "latitude": -6.123874455,
    "longitude": 106.741052,
    "email": "store.elanglautpik@familymartindonesia.com",
    "storePhone": "081119730734",
    "storeHead": "Mohamad Puji Aris Saputra",
    "areaManager": "Kurnia Romadhoni",
    "areaManagerEmail": "kurnia.romadhoni@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0513",
    "name": "UTAN KAYU RAYA",
    "type": "CVS",
    "city": "Jakarta Timur",
    "address": "Jl. Utan Kayu Raya No.77, Kel. Utan Kayu Utara Kec. Matraman,  Jakarta Timur, Jakarta",
    "lat": -6.19571434,
    "lng": 106.8700488,
    "latitude": -6.19571434,
    "longitude": 106.8700488,
    "email": "store.utankayu@familymartindonesia.com",
    "storePhone": "081119760056",
    "storeHead": "Mochamad Rico Fernando",
    "areaManager": "Reza Fitriadi",
    "areaManagerEmail": "reza.fitriadi@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0514",
    "name": "CAMAN RAYA",
    "type": "CVS",
    "city": "Bekasi",
    "address": "Jl. Caman Raya Ruko No.88A-88B, RT 001 RW 003 Kel. Jatibening Baru,  Kec. Pondok Gede, Bekasi Jawa Barat",
    "lat": -6.264516553,
    "lng": 106.9446157,
    "latitude": -6.264516553,
    "longitude": 106.9446157,
    "email": "store.camanraya@familymartindonesia.com",
    "storePhone": "081119760062",
    "storeHead": "Imam Rifai",
    "areaManager": "Indah Sari Safitry",
    "areaManagerEmail": "indah.safitry@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0515",
    "name": "CILEDUG RAYA 2",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Ciledug Raya No.23 A-B, RT.6/RW.5 Cipulir, Kec.  Kby. Lama, Jakarta Selatan Jakarta",
    "lat": -6.237639935,
    "lng": 106.7663375,
    "latitude": -6.237639935,
    "longitude": 106.7663375,
    "email": "store.ciledug2@familymartindonesia.com",
    "storePhone": "081119734576",
    "storeHead": "Liyani Sarah",
    "areaManager": "Aisyah",
    "areaManagerEmail": "aisyah@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0516",
    "name": "BUGIS RAYA",
    "type": "CVS",
    "city": "Jakarta Utara",
    "address": "Jl. Bugis Raya No. 122, RT 005 RW 001 Kel. Kebon Bawang, Kec. Tj.Priok, Jakarta Utara Jakarta",
    "lat": -6.115458481,
    "lng": 106.8873994,
    "latitude": -6.115458481,
    "longitude": 106.8873994,
    "email": "store.bugisraya@familymartindonesia.com",
    "storePhone": "081181454588",
    "storeHead": "Septiana Kurniawati",
    "areaManager": "Retno Hayuning Tias",
    "areaManagerEmail": "retno.tias@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0517",
    "name": "RADEN SALEH RAYA TGR",
    "type": "CVS",
    "city": "Tangerang",
    "address": "Jl. Raden Saleh No.18, RT.01/RW.03, Karang Tengah Kec. Ciledug, Kota Tangerang Banten",
    "lat": -6.219880136,
    "lng": 106.7065352,
    "latitude": -6.219880136,
    "longitude": 106.7065352,
    "email": "store.radensalehraya@familymartindonesia.com",
    "storePhone": "081119735142",
    "storeHead": "Adela Meidianty",
    "areaManager": "Aisyah",
    "areaManagerEmail": "aisyah@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0518",
    "name": "DEWI SARTIKA",
    "type": "CVS",
    "city": "Jakarta Timur",
    "address": "Jl. Dewi Sartika No.44 A RT.9/RW.4 Cawang, Kec. Kramat jati, Kota Jakarta Timur Jakarta",
    "lat": -6.249696406,
    "lng": 106.8660945,
    "latitude": -6.249696406,
    "longitude": 106.8660945,
    "email": "store.dewisartika@familymartindonesia.com",
    "storePhone": "081119730735",
    "storeHead": "Zena Fauzia",
    "areaManager": "Ikhwan Nurfalah",
    "areaManagerEmail": "ikhwan.nurfalah@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0519",
    "name": "JAGAKARSA RAYA",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Jagakarsa Raya No.234, RT10/RW03 Jagakarsa, Kec. Jagakarsa, Jakarta Selatan",
    "lat": -6.330271609,
    "lng": 106.8273105,
    "latitude": -6.330271609,
    "longitude": 106.8273105,
    "email": "store.jagakarsa@familymartindonesia.com",
    "storePhone": "081119805347",
    "storeHead": "Ana Febriani",
    "areaManager": "Mochamad Ahmadi",
    "areaManagerEmail": "mochamad.ahmadi@familymartindonesia.com",
    "regionalManager": "Ceacillia Rica Ekawati",
    "regionalManagerEmail": "cecillia.ekawati@familymartindonesia.com"
  },
  {
    "code": "0520",
    "name": "KOTA WISATA 2",
    "type": "CVS",
    "city": "Bogor",
    "address": "Jl. Raya Kota Wisata, Cluster Virginia L6 No.3 Ciangsana, Kec. Gn. Putri, Bogor Jawa Barat",
    "lat": -6.364884363,
    "lng": 106.9620669,
    "latitude": -6.364884363,
    "longitude": 106.9620669,
    "email": "store.kotawisata2@familymartindonesia.com",
    "storePhone": "081119745939",
    "storeHead": "Mulyadi",
    "areaManager": "M Rizki Dharma Subagja",
    "areaManagerEmail": "m.subagja@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0521",
    "name": "KARANG SATRIA",
    "type": "CVS",
    "city": "Bekasi",
    "address": "Jl. Karang Satria Ruko No.15G-15H, Kel. Duren Jaya, Kec. Bekasi Timur, Bekasi Jawa Barat",
    "lat": -6.232328135,
    "lng": 107.0222768,
    "latitude": -6.232328135,
    "longitude": 107.0222768,
    "email": "store.karangsatria@familymartindonesia.com",
    "storePhone": "081119805340",
    "storeHead": "Desi Ramdani",
    "areaManager": "Indah Sari Safitry",
    "areaManagerEmail": "indah.safitry@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0522",
    "name": "HANKAM RAYA 2",
    "type": "CVS",
    "city": "Bekasi",
    "address": "Jl. Raya Hankam, RT.002/RW.005,  Jatimelati, Kec. Pondok Melati, Bekasi - Jawa Barat",
    "lat": -6.314324004,
    "lng": 106.9247407,
    "latitude": -6.314324004,
    "longitude": 106.9247407,
    "email": "store.jatiwarna@familymartindonesia.com",
    "storePhone": "081119745952",
    "storeHead": "Risky Alfiandi",
    "areaManager": "M Rizki Dharma Subagja",
    "areaManagerEmail": "m.subagja@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0523",
    "name": "ARJUNA SELATAN",
    "type": "CVS",
    "city": "Jakarta Barat",
    "address": "Jl. Arjuna Selatan No.28, RT 002/RW 012 Kebon Jeruk,  Kec. Kb. Jeruk, Jakarta Barat",
    "lat": -6.187197686,
    "lng": 106.7781662,
    "latitude": -6.187197686,
    "longitude": 106.7781662,
    "email": "store.arjunaselatan@familymartindonesia.com",
    "storePhone": "081119722523",
    "storeHead": "Agus Budi Hartoyo",
    "areaManager": "Muhammad Fadil",
    "areaManagerEmail": "muhammad.fadil@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0524",
    "name": "GOLDEN CITY",
    "type": "CVS",
    "city": "Bekasi",
    "address": "Perum Golden City C2 No.16,  Teluk Pucung, Bekasi Utara, Bekasi - Jawa Barat",
    "lat": -6.203663155,
    "lng": 107.0221239,
    "latitude": -6.203663155,
    "longitude": 107.0221239,
    "email": "store.goldencity@familymartindonesia.com",
    "storePhone": "081119745713",
    "storeHead": "Astrid Nur Anggraeni",
    "areaManager": "Muhamad Angkih Maulana",
    "areaManagerEmail": "muhamad.maulana@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0526",
    "name": "SUNGAI LANDAK CILINCING",
    "type": "CVS",
    "city": "Jakarta Utara",
    "address": "Jl. Cilincing Landak No.8, RT.4/RW.8, Kel.Cilincing, Kec. Cilincing, jakarta Utara",
    "lat": -6.103368549,
    "lng": 106.9390887,
    "latitude": -6.103368549,
    "longitude": 106.9390887,
    "email": "store.sungailandak@familymartindonesia.com",
    "storePhone": "081119805342",
    "storeHead": "Muhammad Andi Ridwan",
    "areaManager": "Retno Hayuning Tias",
    "areaManagerEmail": "retno.tias@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0527",
    "name": "CONDET 2",
    "type": "CVS",
    "city": "Jakarta Timur",
    "address": "Jl. Raya Condet No.88D, RT.3/RW.4 Balekambang, Kec. Kramat jati,  Jakarta Timur",
    "lat": -6.279400712,
    "lng": 106.8548772,
    "latitude": -6.279400712,
    "longitude": 106.8548772,
    "email": "store.condet2@familymartindonesia.com",
    "storePhone": "081119754103",
    "storeHead": "Diana Verawati",
    "areaManager": "Fatmi Munajatul Inayah",
    "areaManagerEmail": "fatmi.inayah@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0528",
    "name": "RAYA TENGAH",
    "type": "CVS",
    "city": "Jakarta Timur",
    "address": "Jl. Raya Tengah No.26, RT.5/RW.12, Gedong , Kec. Ps. Rebo, Jakarta Timur Jakarta",
    "lat": -6.296867267,
    "lng": 106.8611645,
    "latitude": -6.296867267,
    "longitude": 106.8611645,
    "email": "store.rayatengah@familymartindonesia.com",
    "storePhone": "081119760060",
    "storeHead": "Falda Rickna Maisyaharani",
    "areaManager": "Yohanes Supriyanto",
    "areaManagerEmail": "yohanes.supriyanto@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0529",
    "name": "MOH KAHFI 1",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Moh. Kahfi 1 No.97, RT.2/RW.1 Jagakarsa Kec. Jagakarsa, Jakarta Selatan Jakarta",
    "lat": -6.346083541,
    "lng": 106.8027452,
    "latitude": -6.346083541,
    "longitude": 106.8027452,
    "email": "store.mohkahfi1@familymartindonesia.com",
    "storePhone": "081181482837",
    "storeHead": "Siti Aliyah",
    "areaManager": "Mochamad Ahmadi",
    "areaManagerEmail": "mochamad.ahmadi@familymartindonesia.com",
    "regionalManager": "Ceacillia Rica Ekawati",
    "regionalManagerEmail": "cecillia.ekawati@familymartindonesia.com"
  },
  {
    "code": "0530",
    "name": "MTHUB TEBET",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "MT Haryono St Unit A1 Jl. H Kavling No.30  Tebet Timur, Kec. Tebet,  Jakarta Selatan",
    "lat": -6.242564758,
    "lng": 106.8583629,
    "latitude": -6.242564758,
    "longitude": 106.8583629,
    "email": "store.mthubtebet@familymartindonesia.com",
    "storePhone": "081119745937",
    "storeHead": "Mariya Ulfa",
    "areaManager": "Ikhwan Nurfalah",
    "areaManagerEmail": "ikhwan.nurfalah@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0531",
    "name": "TEROGONG RAYA",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Terogong Raya No.54, RT.9/RW.10 Cilandak Baru, Kec. Cilandak, Jakarta Selatan",
    "lat": -6.282266682,
    "lng": 106.792557,
    "latitude": -6.282266682,
    "longitude": 106.792557,
    "email": "store.terogong@familymartindonesia.com",
    "storePhone": "081119730736",
    "storeHead": "Mohamad Afif Avianto",
    "areaManager": "Rhobbyatin Muhlida",
    "areaManagerEmail": "rhobbyatin.muhlida@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0532",
    "name": "CITAYAM CENTER",
    "type": "CVS",
    "city": "Depok",
    "address": "Ruko Citayam Center No 26-29  Jl. Raya Citayam, Pondok Jaya,  Kec. Cipayung,  Kota Depok-Jawa Barat",
    "lat": -6.430704068,
    "lng": 106.8103332,
    "latitude": -6.430704068,
    "longitude": 106.8103332,
    "email": "store.citayamcenter@familymartindonesia.com",
    "storePhone": "081119745943",
    "storeHead": "Mayangsari Suprihatin",
    "areaManager": "David Nurrahman",
    "areaManagerEmail": "david.nurrahman@familymartindonesia.com",
    "regionalManager": "Ceacillia Rica Ekawati",
    "regionalManagerEmail": "cecillia.ekawati@familymartindonesia.com"
  },
  {
    "code": "0533",
    "name": "DANAU INDAH RAYA",
    "type": "CVS",
    "city": "Jakarta Utara",
    "address": "Jl. Danau Indah Raya blok C2 No.8 Kel. Sunter Agung, Kec. Tanjung Priok, Jakarta Utara",
    "lat": -6.149909605,
    "lng": 106.8834969,
    "latitude": -6.149909605,
    "longitude": 106.8834969,
    "email": "store.danauindahraya@familymartindonesia.com",
    "storePhone": "081119754101",
    "storeHead": "Farah Damayanti",
    "areaManager": "Nuryaman",
    "areaManagerEmail": "nuryaman@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0534",
    "name": "VILLA REGENCY II",
    "type": "CVS",
    "city": "Tangerang",
    "address": "Villa Tangerang Regensi II Blok AE-1/4, Gelam Jaya, Kec. Pasar Kemis, Tangerang - Banten",
    "lat": -6.170117299,
    "lng": 106.577257,
    "latitude": -6.170117299,
    "longitude": 106.577257,
    "email": "store.villaregency2@familymartindonesia.com",
    "storePhone": "081119745715",
    "storeHead": "MUHAMAD FAISAL AMARULLAH",
    "areaManager": "Muhammad Arif Ikhsandi",
    "areaManagerEmail": "muhammad.ikhsandi@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0535",
    "name": "JUANDA BEKASI",
    "type": "CVS",
    "city": "Bekasi",
    "address": "Jl. Insinyur H. Juanda No.78,  Margahayu, Kec. Bekasi Timur,  Bekasi - Jawa Barat",
    "lat": -6.242390173,
    "lng": 107.0043574,
    "latitude": -6.242390173,
    "longitude": 107.0043574,
    "email": "store.juandabekasi@familymartindonesia.com",
    "storePhone": "081181410180",
    "storeHead": "Aldi Rachandi Hidayat",
    "areaManager": "Muhamad Angkih Maulana",
    "areaManagerEmail": "muhamad.maulana@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0536",
    "name": "BOULEVARD LA",
    "type": "CVS",
    "city": "Jakarta Utara",
    "address": "Jalan Raya Boulevard Blok LA 6 No.10-11, RT.15/RW.11, Klp. Gading Timur, Kec. Kelapa Gading, Jakarta Utara 14240",
    "lat": -6.158327201,
    "lng": 106.9064484,
    "latitude": -6.158327201,
    "longitude": 106.9064484,
    "email": "store.boulevardla@familymartindonesia.com",
    "storePhone": "081119763709",
    "storeHead": "Mitha Seviana",
    "areaManager": "Abdul Wahed",
    "areaManagerEmail": "abdul.wahed@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0538",
    "name": "TANAH TINGGI TIMUR",
    "type": "CVS",
    "city": "Jakarta Pusat",
    "address": "Jl. Tanah Tinggi Timur No. 8 RT 005 RW 002 Harapan Mulia, Kemayoran, Jakarta Pusat",
    "lat": -6.17259165,
    "lng": 106.8523975,
    "latitude": -6.17259165,
    "longitude": 106.8523975,
    "email": "store.tanahtinggitimur@familymartindonesia.com",
    "storePhone": "081181410163",
    "storeHead": "Daffa Arya Putra",
    "areaManager": "Tri Mulyadi",
    "areaManagerEmail": "tri.mulyadi@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0539",
    "name": "AMPERA RAYA",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Ampera Raya No.27 RT 008 RW 002 Cilandak Timur, Pasar Minggu, Jakarta Selatan",
    "lat": -6.286167559,
    "lng": 106.8186224,
    "latitude": -6.286167559,
    "longitude": 106.8186224,
    "email": "store.amperaraya@familymartindonesia.com",
    "storePhone": "081181482843",
    "storeHead": "Ardiah Nur Syifa",
    "areaManager": "Ima Nur Aisyah",
    "areaManagerEmail": "ima.aisyah@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0540",
    "name": "REST AREA KM 39 A",
    "type": "CVS",
    "city": "Bekasi",
    "address": "Tol Jakarta-Cikampek Km No.39 A, Pasirtanjung, Kec. Cikarang Pusat, Kabupaten Bekasi - Jawa Barat",
    "lat": -6.347646758,
    "lng": 107.2055134,
    "latitude": -6.347646758,
    "longitude": 107.2055134,
    "email": "store.restarea39a@familymartindonesia.com",
    "storePhone": "081181410179",
    "storeHead": "Nabila Dwi Rahayu Mufe",
    "areaManager": "Rani Citra Dewi",
    "areaManagerEmail": "rani.dewi@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0541",
    "name": "REST AREA KM 19 B",
    "type": "CVS",
    "city": "Bekasi",
    "address": "Tol Jakarta - Cikampek Km 19 B, Jl. Wareng Lambangsari, Jawa Barat",
    "lat": -6.271296125,
    "lng": 107.0391906,
    "latitude": -6.271296125,
    "longitude": 107.0391906,
    "email": "store.restarea19b@familymartindonesia.com",
    "storePhone": "081181410176",
    "storeHead": "Zaenal Nugraha",
    "areaManager": "Rheza Fakhrian Sampurno",
    "areaManagerEmail": "rheza.sampurno@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0542",
    "name": "HYBRIDA KELAPA GADING",
    "type": "CVS",
    "city": "Jakarta Utara",
    "address": "Jl. Raya Kelapa Hybrida, Blok RA3, No. 16-17,RT.8/RW.12, Kelapa Gading Baru, Kec. Klp.Gading, Jakarta Utara, Jakarta, 14250",
    "lat": -6.148120724,
    "lng": 106.9108363,
    "latitude": -6.148120724,
    "longitude": 106.9108363,
    "email": "store.hybridakelapagading@familymartindonesia.com",
    "storePhone": "081181410188",
    "storeHead": "Diah Hardiati",
    "areaManager": "Abdul Wahed",
    "areaManagerEmail": "abdul.wahed@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0543",
    "name": "TAJUR RAYA",
    "type": "CVS",
    "city": "Bogor",
    "address": "Jl. Raya Tajur No.34, RT.04/RW.01, Pakuan, Kec. Bogor Selatan, Kota Bogor, Jawa Barat, 16134",
    "lat": -6.627651566,
    "lng": 106.8227073,
    "latitude": -6.627651566,
    "longitude": 106.8227073,
    "email": "store.tajurraya@familymartindonesia.com",
    "storePhone": "081119757532",
    "storeHead": "Nurlia Febriana",
    "areaManager": "Yudi Lesmana",
    "areaManagerEmail": "yudi.lesmana@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0544",
    "name": "KEMANG 2",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Kemang Raya No.130, RT.3/RW.2,Bangka Kec. Mampang Prapatan,Jakarta Selatan",
    "lat": -6.272818939,
    "lng": 106.8150301,
    "latitude": -6.272818939,
    "longitude": 106.8150301,
    "email": "store.kemang2@familymartindonesia.com",
    "storePhone": "081181410165",
    "storeHead": "Eka Mayang Tika Rahayu",
    "areaManager": "Amir",
    "areaManagerEmail": "amir@familymartindonesia.com",
    "regionalManager": "Muhammad Esa Mulya Nugraha",
    "regionalManagerEmail": "esa.nugraha@familymartindonesia.com"
  },
  {
    "code": "0545",
    "name": "PENJERNIHAN 1",
    "type": "CVS",
    "city": "Jakarta Pusat",
    "address": "Jl. Penjernihan I No.27, RT.2/RW.7, Bendungan Hilir, Kecamatan Tanah Abang, Jakarta Pusat 10210",
    "lat": -6.20116718,
    "lng": 106.8105604,
    "latitude": -6.20116718,
    "longitude": 106.8105604,
    "email": "store.penjernihan@familymartindonesia.com",
    "storePhone": "081119763712",
    "storeHead": "Namira Marsya Putri Andini",
    "areaManager": "Demas Ramanda",
    "areaManagerEmail": "demas.ramanda@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0546",
    "name": "MANDIRI DIGITAL TOWER",
    "type": "Office",
    "city": "Jakarta Barat",
    "address": "Letjen S. Parman St, RT.12/RW.6, Tomang, Grogol petamburan, Jakarta Barat, Jakarta, 11440",
    "lat": -6.174049972,
    "lng": 106.7917432,
    "latitude": -6.174049972,
    "longitude": 106.7917432,
    "email": "store.mandiridigitaltower@familymartindonesia.com",
    "storePhone": "081119760058",
    "storeHead": "Rike Yudha Santika",
    "areaManager": "Muhammad Fadil",
    "areaManagerEmail": "muhammad.fadil@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0547",
    "name": "INPRES RAYA",
    "type": "CVS",
    "city": "Jakarta Timur",
    "address": "Jl. Raya Inpres RT.3/RW.3, Kp. Tengah Kec. Kramat jati, Kota Jakarta Timur",
    "lat": -6.286537989,
    "lng": 106.8625344,
    "latitude": -6.286537989,
    "longitude": 106.8625344,
    "email": "store.inpresraya@familymartindonesia.com",
    "storePhone": "081181410159",
    "storeHead": "Ananda Rizqia Salsabila",
    "areaManager": "Fatmi Munajatul Inayah",
    "areaManagerEmail": "fatmi.inayah@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0548",
    "name": "DRAMAGA",
    "type": "CVS",
    "city": "Bogor",
    "address": "Jl. Raya Dramaga KM. 07, RT.02/RW.01,Margajaya, Kec. Bogor Barat, Kota Bogor",
    "lat": -6.572336687,
    "lng": 106.7480756,
    "latitude": -6.572336687,
    "longitude": 106.7480756,
    "email": "store.dramaga@familymartindonesia.com",
    "storePhone": "081181418442",
    "storeHead": "Dadang Hidayatulloh",
    "areaManager": "Perdiyansah",
    "areaManagerEmail": "perdiyansah@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0549",
    "name": "SURYA KENCANA PAMULANG",
    "type": "CVS",
    "city": "Tangerang",
    "address": "Jl. Surya Kencana, RT 006/RW 002, Pamulang Barat,Tangerang Selatan 15417, Banten",
    "lat": -6.359041255,
    "lng": 106.7334395,
    "latitude": -6.359041255,
    "longitude": 106.7334395,
    "email": "store.suryakencanapamulang@familymartindonesia.com",
    "storePhone": "081181410174",
    "storeHead": "Yamin Nurhadi",
    "areaManager": "Rozi Maiza Putra",
    "areaManagerEmail": "rozi.putra@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0550",
    "name": "BENDUNGAN HILIR 2",
    "type": "CVS",
    "city": "Jakarta Pusat",
    "address": "Jl. Bendungan Hilir Raya Blok G2 No.12, RT 014/RW 03, Bendungan Hilir, Tanah Abang, Jakarta Pusat 10210",
    "lat": -6.209477286,
    "lng": 106.8120703,
    "latitude": -6.209477286,
    "longitude": 106.8120703,
    "email": "store.benhil2@familymartindonesia.com",
    "storePhone": "081181418440",
    "storeHead": "Ardian Danu Nurkholis",
    "areaManager": "Demas Ramanda",
    "areaManagerEmail": "demas.ramanda@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0551",
    "name": "KRESEK RAYA",
    "type": "CVS",
    "city": "Jakarta Barat",
    "address": "Jl. Kresek Raya, Kom. Kosambi Baru Blok E No 2 Duri Kosambi, Kec. Cengkareng, Jakarta Barat",
    "lat": -6.176917649,
    "lng": 106.709971,
    "latitude": -6.176917649,
    "longitude": 106.709971,
    "email": "store.kresekraya@familymartindonesia.com",
    "storePhone": "081181446784",
    "storeHead": "Titania Melinda",
    "areaManager": "Muhamad Ismail",
    "areaManagerEmail": "muhamad.ismail@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0552",
    "name": "SENOPATI",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Senopati No.33, Senayan, Kec. Kebayoran Baru, Jakarta Selatan",
    "lat": -6.230901822,
    "lng": 106.8089182,
    "latitude": -6.230901822,
    "longitude": 106.8089182,
    "email": "store.senopati@familymartindonesia.com",
    "storePhone": "081111317868",
    "storeHead": "Andika Wahyudi Saputro",
    "areaManager": "Ardianto Prayogo",
    "areaManagerEmail": "ardianto.prayogo@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0554",
    "name": "KEDOYA PESING",
    "type": "CVS",
    "city": "Jakarta Barat",
    "address": "Jl. Kedoya Pesing No.6, RT.2/RW.2, Kedoya Selatan, Kec. Kebon Jeruk, Jakarta Barat, Jakarta, 11520",
    "lat": -6.178272166126983,
    "lng": 106.7575780036992,
    "latitude": -6.178272166126983,
    "longitude": 106.7575780036992,
    "email": "store.kedoyapesing@familymartindonesia.com",
    "storePhone": "081181446786",
    "storeHead": "",
    "areaManager": "Abdul Khair",
    "areaManagerEmail": "abdul.khair@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0555",
    "name": "RE MARTADINATA",
    "type": "CVS",
    "city": "Bekasi",
    "address": "Jl. RE. Martadinata No.19-20, Karangbaru, Kec. Cikarang Utara, Bekasi, Jawa Barat, 17530",
    "lat": -6.262336925,
    "lng": 107.141444,
    "latitude": -6.262336925,
    "longitude": 107.141444,
    "email": "store.remartadinata@familymartindonesia.com",
    "storePhone": "081181446801",
    "storeHead": "Farra Ricknaviolita",
    "areaManager": "Rani Citra Dewi",
    "areaManagerEmail": "rani.dewi@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0556",
    "name": "BOSIH RAYA",
    "type": "CVS",
    "city": "Bekasi",
    "address": "Jl. Bosih Raya No.6, RT.6/RW.7,Wanasari Kec. Cibitung, Kab. Bekasi Jawa Barat",
    "lat": -6.248236627,
    "lng": 107.0887383,
    "latitude": -6.248236627,
    "longitude": 107.0887383,
    "email": "store.bosihraya@familymartindonesia.com",
    "storePhone": "081181446797",
    "storeHead": "Feren Oktavia",
    "areaManager": "Indah Sari Safitry",
    "areaManagerEmail": "indah.safitry@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0557",
    "name": "MARGONDA RAYA",
    "type": "CVS",
    "city": "Depok",
    "address": "Jl. Margonda No.277, Pondok Cina, Kec. Beji, Depok",
    "lat": -6.378672318,
    "lng": 106.8316139,
    "latitude": -6.378672318,
    "longitude": 106.8316139,
    "email": "store.margondaraya@familymartindonesia.com",
    "storePhone": "081181454586",
    "storeHead": "Zafira Damayanti",
    "areaManager": "David Nurrahman",
    "areaManagerEmail": "david.nurrahman@familymartindonesia.com",
    "regionalManager": "Ceacillia Rica Ekawati",
    "regionalManagerEmail": "cecillia.ekawati@familymartindonesia.com"
  },
  {
    "code": "0558",
    "name": "CIDENG BARAT",
    "type": "CVS",
    "city": "Jakarta Pusat",
    "address": "Jl. Cideng Barat No.88A 4, RT.14/RW.1, Cideng, Kec. Gambir, Jakarta Pusat, Jakarta , 10150",
    "lat": -6.178751473,
    "lng": 106.812503,
    "latitude": -6.178751473,
    "longitude": 106.812503,
    "email": "store.cidengbarat@familymartindonesia.com",
    "storePhone": "081181460872",
    "storeHead": "Muhammad Iqbal",
    "areaManager": "Tri Mulyadi",
    "areaManagerEmail": "tri.mulyadi@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0559",
    "name": "KOMODOR HALIM",
    "type": "CVS",
    "city": "Jakarta Timur",
    "address": "Jl. Komodor Halim Perdana Kusuma No.1, RT.3/RW.7, Halim Perdanakusuma, Kec. Makasar, Jakarta Timur, Jakarta, 13610",
    "lat": -6.266625105,
    "lng": 106.8815973,
    "latitude": -6.266625105,
    "longitude": 106.8815973,
    "email": "store.komodorhalim@familymartindonesia.com",
    "storePhone": "081181410186",
    "storeHead": "Muhammad Riduan",
    "areaManager": "Reinaldi",
    "areaManagerEmail": "reinaldi@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0560",
    "name": "KAPUK RAYA",
    "type": "CVS",
    "city": "Jakarta Utara",
    "address": "Jl.Kapuk Muara Raya RT.2/RW.3,Kamal Muara Kec. Penjaringan,Jakarta Utara Jakarta",
    "lat": -6.130298656,
    "lng": 106.7454953,
    "latitude": -6.130298656,
    "longitude": 106.7454953,
    "email": "store.kapukraya@familymartindonesia.com",
    "storePhone": "081181446795",
    "storeHead": "Sri Fathonah",
    "areaManager": "Kurnia Romadhoni",
    "areaManagerEmail": "kurnia.romadhoni@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0561",
    "name": "JATIKRAMAT RAYA",
    "type": "CVS",
    "city": "Bekasi",
    "address": "Jl. Raya Jatikramat No.183,RT.004/RW.001 Jatikramat, Kec. Jatiasih,",
    "lat": -6.288039076,
    "lng": 106.9424056,
    "latitude": -6.288039076,
    "longitude": 106.9424056,
    "email": "store.jatikramatraya@familymartindonesia.com",
    "storePhone": "081181482855",
    "storeHead": "Muhammad Ghozali Syahlan",
    "areaManager": "Rheza Fakhrian Sampurno",
    "areaManagerEmail": "rheza.sampurno@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0562",
    "name": "KARANG SATRIA 2",
    "type": "CVS",
    "city": "Bekasi",
    "address": "Jl. Karang Satria, RT 1/RW 2, Karangsatria, Kec. Tambun Utara, Kab. Bekasi - Jawa Barat",
    "lat": -6.214840682,
    "lng": 107.0332484,
    "latitude": -6.214840682,
    "longitude": 107.0332484,
    "email": "store.karangsatria2@familymartindonesia.com",
    "storePhone": "081181446803",
    "storeHead": "Alvira Listiani",
    "areaManager": "Indah Sari Safitry",
    "areaManagerEmail": "indah.safitry@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0563",
    "name": "KESEHATAN (TIMUR)",
    "type": "CVS",
    "city": "Jakarta Timur",
    "address": "Jl. Kesehatan No 17-17B RT 04/RW 07,  Kel.Gedong, Kec Pasar Rebo, Jakarta Timur",
    "lat": -6.304575381,
    "lng": 106.8589993,
    "latitude": -6.304575381,
    "longitude": 106.8589993,
    "email": "store.kesehatan@familymartindonesia.com",
    "storePhone": "081114561066",
    "storeHead": "Aulia Noviriana Sari",
    "areaManager": "Yohanes Supriyanto",
    "areaManagerEmail": "yohanes.supriyanto@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0564",
    "name": "KEMAYORAN GEMPOL",
    "type": "CVS",
    "city": "Jakarta Pusat",
    "address": "Jl. Kemayoran Gempol No.16 RT.10/RW.8 Kec. Kemayoran, Jakarta Pusat",
    "lat": -6.16118524,
    "lng": 106.84968,
    "latitude": -6.16118524,
    "longitude": 106.84968,
    "email": "store.kemayorangempol@familymartindonesia.com",
    "storePhone": "081181460874",
    "storeHead": "Heni Mustika YS",
    "areaManager": "Tri Mulyadi",
    "areaManagerEmail": "tri.mulyadi@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0565",
    "name": "WISMA BHAKTI MULYA",
    "type": "Office",
    "city": "Jakarta Pusat",
    "address": "Jl. Kramat Raya No.160, RT.2/RW.2, Kenari Kec. Senen,  Jakarta Pusat",
    "lat": -6.189607718,
    "lng": 106.8466019,
    "latitude": -6.189607718,
    "longitude": 106.8466019,
    "email": "store.wismabhaktimulya@familymartindonesia.com",
    "storePhone": "081181465359",
    "storeHead": "Firdo Saragih",
    "areaManager": "Taufiq Qurohman",
    "areaManagerEmail": "taufiq.qurohman@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0566",
    "name": "REST AREA KM 6 B",
    "type": "CVS",
    "city": "Bekasi",
    "address": "Jl. Tol Jakarta - Cikampek, RT.006/RW.002 Jatibening Baru, Pondok Gede, Bekasi - Jawa Barat",
    "lat": -6.258562041,
    "lng": 106.9281208,
    "latitude": -6.258562041,
    "longitude": 106.9281208,
    "email": "store.restareakm6b@familymartindonesia.com",
    "storePhone": "081181482849",
    "storeHead": "Elvi Ristiana",
    "areaManager": "Rheza Fakhrian Sampurno",
    "areaManagerEmail": "rheza.sampurno@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0567",
    "name": "HASYIM ASHARI CIPONDOH",
    "type": "CVS",
    "city": "Tangerang",
    "address": "Jl. KH. Hasyim Ashari No.47, RT.002/RW.009 Cipondoh, Kec. Cipondoh, Tangerang",
    "lat": -6.193412798,
    "lng": 106.6737758,
    "latitude": -6.193412798,
    "longitude": 106.6737758,
    "email": "store.hasyimashari@familymartindonesia.com",
    "storePhone": "081181454595",
    "storeHead": "Alam Setiawan",
    "areaManager": "Ahmad Subhan Maulana",
    "areaManagerEmail": "ahmad.maulana@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0568",
    "name": "PONDOK KOPI 2",
    "type": "CVS",
    "city": "Jakarta Timur",
    "address": "Jl. Robusta Raya Blok C No 11 RT.1/RW.3, Pondok Kopi, Kec. Duren Sawit, Jakarta Timur",
    "lat": -6.228149524,
    "lng": 106.9437369,
    "latitude": -6.228149524,
    "longitude": 106.9437369,
    "email": "store.pondokkopi2@familymartindonesia.com",
    "storePhone": "081181494370",
    "storeHead": "Luthfiyah Septiyani",
    "areaManager": "M Rizki Dharma Subagja",
    "areaManagerEmail": "m.subagja@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0569",
    "name": "H. NAWI RAYA",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. H. Nawi Raya No.3 RT 001/002, Gandaria Selatan Kec. Cilandak, Jakarta Selatan Jakarta",
    "lat": -6.264115282,
    "lng": 106.7965265,
    "latitude": -6.264115282,
    "longitude": 106.7965265,
    "email": "store.h.nawiraya@familymartindonesia.com",
    "storePhone": "081181465362",
    "storeHead": "Juliyana",
    "areaManager": "Amir Ashari",
    "areaManagerEmail": "amir.ashari@familymartindonesia.com",
    "regionalManager": "Muhammad Esa Mulya Nugraha",
    "regionalManagerEmail": "esa.nugraha@familymartindonesia.com"
  },
  {
    "code": "0570",
    "name": "CIPUTAT RAYA",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Ciputat Raya No.97 1, RT.1/RW.11 Pondok Pinang Kec. Kebayoran Lama, Jakarta Selatan",
    "lat": -6.267949357,
    "lng": 106.7748178,
    "latitude": -6.267949357,
    "longitude": 106.7748178,
    "email": "store.ciputatraya@familymartindonesia.com",
    "storePhone": "081181482840",
    "storeHead": "Juhnetry Jasimto Pandapotan Saragih",
    "areaManager": "Poltak Boy Martins Ramayanto Siburian",
    "areaManagerEmail": "poltak.siburian@familymartindonesia.com",
    "regionalManager": "Muhammad Esa Mulya Nugraha",
    "regionalManagerEmail": "esa.nugraha@familymartindonesia.com"
  },
  {
    "code": "0572",
    "name": "SATRIO",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Dr Satrio No.289 RT.1/RW.1, Kel. Karet Kuningan, Kec. Setiabudi, Jakarta Selatan 12940",
    "lat": -6.217614948,
    "lng": 106.8196238,
    "latitude": -6.217614948,
    "longitude": 106.8196238,
    "email": "store.satrio@familymartindonesia.com",
    "storePhone": "081181494373",
    "storeHead": "Miftahul Jannah",
    "areaManager": "Rosita",
    "areaManagerEmail": "rosita@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0573",
    "name": "DELI KOJA",
    "type": "CVS",
    "city": "Jakarta Utara",
    "address": "Jl. Deli No. 13, RT 011/RW 007 Kel. Koja, Kec. Koja, Jakarta Utara, Jakarta",
    "lat": -6.109025248,
    "lng": 106.8992716,
    "latitude": -6.109025248,
    "longitude": 106.8992716,
    "email": "store.delikoja@familymartindonesia.com",
    "storePhone": "081114432350",
    "storeHead": "Dita Jahro Marsela",
    "areaManager": "Retno Hayuning Tias",
    "areaManagerEmail": "retno.tias@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0575",
    "name": "SKY HOUSE APARTEMEN",
    "type": "Housing",
    "city": "Tangerang",
    "address": "Apartemen Sky House Tower Kenshington, Unit KS-GI Sampora, Kec. Cisauk,  Tangerang",
    "lat": -6.303327787342854,
    "lng": 106.64947300679108,
    "latitude": -6.303327787342854,
    "longitude": 106.64947300679108,
    "email": "store.skyhouseapart@familymartindonesia.com",
    "storePhone": "081114640914",
    "storeHead": "",
    "areaManager": "Vindia Wulandari",
    "areaManagerEmail": "vindia.wulandari@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0576",
    "name": "AMPERA PADEMANGAN BARAT",
    "type": "CVS",
    "city": "Jakarta Utara",
    "address": "Jl. Ampera 7 Jl. Budi Mulia No. 8N-8O, RT.9/RW.15 Pademanga barat, Kec. Pademangan, Jakarta Utara",
    "lat": -6.134148973,
    "lng": 106.838107,
    "latitude": -6.134148973,
    "longitude": 106.838107,
    "email": "store.amperapadamangan@familymartindonesia.com",
    "storePhone": "081181482834",
    "storeHead": "Mauliddia",
    "areaManager": "Arha Charisma Susila",
    "areaManagerEmail": "arha.susila@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0577",
    "name": "RADEN SALEH DEPOK",
    "type": "CVS",
    "city": "Depok",
    "address": "Jl. Raden Saleh RT 002 RW 005, Sukmajaya, Kec. Sukmajaya, Depok",
    "lat": -6.408900608,
    "lng": 106.8405324,
    "latitude": -6.408900608,
    "longitude": 106.8405324,
    "email": "store.radensalehdepok@familymartindonesia.com",
    "storePhone": "081114558529",
    "storeHead": "Fahri Rizki",
    "areaManager": "David Nurrahman",
    "areaManagerEmail": "david.nurrahman@familymartindonesia.com",
    "regionalManager": "Ceacillia Rica Ekawati",
    "regionalManagerEmail": "cecillia.ekawati@familymartindonesia.com"
  },
  {
    "code": "0578",
    "name": "CILEDUG RAYA 3",
    "type": "CVS",
    "city": "Tangerang",
    "address": "Jl. Ciledug Raya 002 RT.003/RW.001, Larangan Utara Kec. Larangan, Tangerang",
    "lat": -6.23268786,
    "lng": 106.7318701,
    "latitude": -6.23268786,
    "longitude": 106.7318701,
    "email": "store.ciledugraya3@familymartindonesia.com",
    "storePhone": "081181493389",
    "storeHead": "Vani Fitriyani",
    "areaManager": "Aisyah",
    "areaManagerEmail": "aisyah@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0581",
    "name": "SPBU BP ANTASARI",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Pangeran Antasari No.12, RT.6/RW.2 Cipete Utara, Kec. Cilandak, Jakarta Selatan",
    "lat": -6.285971749,
    "lng": 106.8076223,
    "latitude": -6.285971749,
    "longitude": 106.8076223,
    "email": "store.bpantasari@familymartindonesia.com",
    "storePhone": "081181482846",
    "storeHead": "Della Tri Anggraini",
    "areaManager": "Poltak Boy Martins Ramayanto Siburian",
    "areaManagerEmail": "poltak.siburian@familymartindonesia.com",
    "regionalManager": "Muhammad Esa Mulya Nugraha",
    "regionalManagerEmail": "esa.nugraha@familymartindonesia.com"
  },
  {
    "code": "0582",
    "name": "CHRYSANT GREEN PRAMUKA",
    "type": "FamiSuper",
    "city": "Jakarta Pusat",
    "address": "Ruko Tower Chrysant Green Pramuka City Lt.GF Unit DP1/GF 08-11 &08A-11A Jl. Jenderal Ahmad Yani, Kec. Cempaka Putih, Jakarta Pusat\nJakarta Pusat",
    "lat": -6.18792193,
    "lng": 106.8724292,
    "latitude": -6.18792193,
    "longitude": 106.8724292,
    "email": "store.chrysantgreenpramuka@familymartindonesia.com",
    "storePhone": "081181493392",
    "storeHead": "Maulana Ibrahim",
    "areaManager": "Satrio Handoyo",
    "areaManagerEmail": "satrio.handoyo@familymartindonesia.com",
    "regionalManager": "Sariyo, SS",
    "regionalManagerEmail": "sariyo@familymartindonesia.com"
  },
  {
    "code": "0583",
    "name": "TIPAR CAKUNG",
    "type": "CVS",
    "city": "Jakarta Utara",
    "address": "Jl. Tipar Cakung No.7, RT.1/RW.3, Sukapura, Kec. Cilincing,  Jakarta Utara Jakarta",
    "lat": -6.158562162,
    "lng": 106.930916,
    "latitude": -6.158562162,
    "longitude": 106.930916,
    "email": "store.tiparcakung@familymartindonesia.com",
    "storePhone": "081114432348",
    "storeHead": "Vela Rohdiani",
    "areaManager": "Abdul Wahed",
    "areaManagerEmail": "abdul.wahed@familymartindonesia.com",
    "regionalManager": "Natasha A Putri Christiani",
    "regionalManagerEmail": "natasha.christiani@familymartindonesia.com"
  },
  {
    "code": "0585",
    "name": "RADEN FATAH",
    "type": "CVS",
    "city": "Tangerang",
    "address": "Jl. Raden Patah No.17d, RT.002/RW.008 Kel. Parung Serab, Kec. Ciledug, Tangerang",
    "lat": -6.249038061,
    "lng": 106.7026429,
    "latitude": -6.249038061,
    "longitude": 106.7026429,
    "email": "store.radenfatah@familymartindonesia.com",
    "storePhone": "081114556058",
    "storeHead": "Alfian Dwi Wibowo",
    "areaManager": "Aisyah",
    "areaManagerEmail": "aisyah@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0586",
    "name": "JAGAKARSA RAYA 2",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Raya Jagakarsa Kp.Kandang No.50, RT.6/RW.4 Kel, Kec. Jagakarsa, Jakarta Selatan",
    "lat": -6.327021892,
    "lng": 106.8144274,
    "latitude": -6.327021892,
    "longitude": 106.8144274,
    "email": "store.jagakarsaraya2@familymartindonesia.com",
    "storePhone": "081114556059",
    "storeHead": "Rafi Dwi Septiansyah",
    "areaManager": "Mochamad Ahmadi",
    "areaManagerEmail": "mochamad.ahmadi@familymartindonesia.com",
    "regionalManager": "Ceacillia Rica Ekawati",
    "regionalManagerEmail": "cecillia.ekawati@familymartindonesia.com"
  },
  {
    "code": "0587",
    "name": "H. NAMAN",
    "type": "CVS",
    "city": "Jakarta Timur",
    "address": "Jl. H naman No.31 RT 013 RW 003, Kel. Pondok Kelapa, Kec. Duren Sawit, Jakarta Timur",
    "lat": -6.242426833,
    "lng": 106.9427905,
    "latitude": -6.242426833,
    "longitude": 106.9427905,
    "email": "store.hnaman@familymartindonesia.com",
    "storePhone": "081114405171",
    "storeHead": "Muhammad Aidi Maulidi",
    "areaManager": "M Rizki Dharma Subagja",
    "areaManagerEmail": "m.subagja@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0588",
    "name": "KH.M USMAN KUKUSAN",
    "type": "CVS",
    "city": "Depok",
    "address": "Jl. Kukusan Raya No.88,  Kel. Kukusan, Kec. Beji, Depok",
    "lat": -6.3649828,
    "lng": 106.814632,
    "latitude": -6.3649828,
    "longitude": 106.814632,
    "email": "store.usmankukusan@familymartindonesia.com",
    "storePhone": "081114404869",
    "storeHead": "Aelva Indriani Utomo",
    "areaManager": "Mochamad Ahmadi",
    "areaManagerEmail": "mochamad.ahmadi@familymartindonesia.com",
    "regionalManager": "Ceacillia Rica Ekawati",
    "regionalManagerEmail": "cecillia.ekawati@familymartindonesia.com"
  },
  {
    "code": "0589",
    "name": "BOROBUDUR RAYA",
    "type": "CVS",
    "city": "Tangerang",
    "address": "Jl. Borobudur Raya No. 45-45A,  Cibodas Baru, Cibodas Tangerang - Banten",
    "lat": -6.209187142,
    "lng": 106.6040835,
    "latitude": -6.209187142,
    "longitude": 106.6040835,
    "email": "store.borobudurraya@familymartindonesia.com",
    "storePhone": "081114404872",
    "storeHead": "Agung Maulana",
    "areaManager": "Muhammad Arif Ikhsandi",
    "areaManagerEmail": "muhammad.ikhsandi@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0590",
    "name": "IR. H JUANDA CIPUTAT",
    "type": "CVS",
    "city": "Tangerang Selatan",
    "address": "Jl. Ir H. Juanda No.6, Cireundeu RT 001/RW 008  Kec.Ciputat Timur, Tangerang Selatan",
    "lat": -6.30164789,
    "lng": 106.7615913,
    "latitude": -6.30164789,
    "longitude": 106.7615913,
    "email": "store.juandaciputat@familymartindonesia.com",
    "storePhone": "081114404860",
    "storeHead": "Aulia Kartika Dewi",
    "areaManager": "Ima Nur Aisyah",
    "areaManagerEmail": "ima.aisyah@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0591",
    "name": "KEBAGUSAN RAYA",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Raya Kebagusan RT 002 RW 004 kel. Kebagusan Kec. Pasar Minggu, Jakarta Selatan",
    "lat": -6.317132073,
    "lng": 106.8250613,
    "latitude": -6.317132073,
    "longitude": 106.8250613,
    "email": "store.kebagusanraya@familymartindonesia.com",
    "storePhone": "081114404884",
    "storeHead": "Muhammad Yacub",
    "areaManager": "Mochamad Ahmadi",
    "areaManagerEmail": "mochamad.ahmadi@familymartindonesia.com",
    "regionalManager": "Ceacillia Rica Ekawati",
    "regionalManagerEmail": "cecillia.ekawati@familymartindonesia.com"
  },
  {
    "code": "0592",
    "name": "SRENGSENG RAYA",
    "type": "CVS",
    "city": "Jakarta Barat",
    "address": "Jl. Srengseng Raya No.33A-33B, RT.4/RW.3 Kel. Srengseng, Kec. Kembangan,  Jakarta Barat",
    "lat": -6.215540938,
    "lng": 106.7597148,
    "latitude": -6.215540938,
    "longitude": 106.7597148,
    "email": "store.srengsengraya@familymartindonesia.com",
    "storePhone": "081114558526",
    "storeHead": "Safira Azzahra",
    "areaManager": "Aisyah",
    "areaManagerEmail": "aisyah@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0593",
    "name": "BINTARO RAYA",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Bintaro Raya No.21B-C, RT.011/RW 010 Kel. Kby. Lama Utara, Kec. Kby Lama Jakarta Selatan, Jakarta",
    "lat": -6.253406702,
    "lng": 106.7755934,
    "latitude": -6.253406702,
    "longitude": 106.7755934,
    "email": "store.bintaroraya@familymartindonesia.com",
    "storePhone": "081114404863",
    "storeHead": "Teuku Muhammad Azmi Syauqi",
    "areaManager": "Alvi Naldi",
    "areaManagerEmail": "alvi.naldi@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0594",
    "name": "BLOK M",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Panglima Polim No.5, RT 004 RW 001,Melawai Kec. Kby. Baru, Jakarta Selatan",
    "lat": -6.244686862,
    "lng": 106.7984193,
    "latitude": -6.244686862,
    "longitude": 106.7984193,
    "email": "store.blokm@familymartindonesia.com",
    "storePhone": "081114404878",
    "storeHead": "Hikbal",
    "areaManager": "Poltak Boy Martins Ramayanto Siburian",
    "areaManagerEmail": "poltak.siburian@familymartindonesia.com",
    "regionalManager": "Muhammad Esa Mulya Nugraha",
    "regionalManagerEmail": "esa.nugraha@familymartindonesia.com"
  },
  {
    "code": "0595",
    "name": "TAMAN YASMIN",
    "type": "CVS",
    "city": "Bogor",
    "address": "Jl. Ring Road Taman Yasmin, RT.05/RW.09,Curugmekar, Kec. Tanah Sereal, Bogor Jawa Barat",
    "lat": -6.556180899,
    "lng": 106.7772847,
    "latitude": -6.556180899,
    "longitude": 106.7772847,
    "email": "store.tamanyasmin@familymartindonesia.com",
    "storePhone": "081111304912",
    "storeHead": "Mohamad Adrian",
    "areaManager": "Perdiyansah",
    "areaManagerEmail": "perdiyansah@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0596",
    "name": "ARUMAYA FINANCIAL CENTER",
    "type": "Office",
    "city": "Jakarta Selatan",
    "address": "Arumaya Financial Center Office Unit No. 2-05 lt 2 Jl.RA Kartini,Jl.Lebak Bulus 1 Lebak Bulus, Cilandak, Jakarta Selatan",
    "lat": -6.291816175,
    "lng": 106.7834756,
    "latitude": -6.291816175,
    "longitude": 106.7834756,
    "email": "store.arumayafinancialcenter@familymartindonesia.com",
    "storePhone": "081181494379",
    "storeHead": "Liza Octaviani",
    "areaManager": "Amir Ashari",
    "areaManagerEmail": "amir.ashari@familymartindonesia.com",
    "regionalManager": "Muhammad Esa Mulya Nugraha",
    "regionalManagerEmail": "esa.nugraha@familymartindonesia.com"
  },
  {
    "code": "0598",
    "name": "HAJI LEBAR",
    "type": "CVS",
    "city": "Jakarta Barat",
    "address": "Jl. H. Lebar No.4 Blok.99, Meruya Utara,Kec. Kembangan, Jakarta Barat",
    "lat": -6.200917124,
    "lng": 106.7315089,
    "latitude": -6.200917124,
    "longitude": 106.7315089,
    "email": "store.hajilebar@familymartindonesia.com",
    "storePhone": "081114404887",
    "storeHead": "Muhammad Rafli Idris",
    "areaManager": "Aisyah",
    "areaManagerEmail": "aisyah@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0599",
    "name": "RS MEDISTRA",
    "type": "Hotel/ Rumah Sakit",
    "city": "Jakarta Selatan",
    "address": "Gedung 2 lt. 1, Jl. Gatot Subroto No.59,RT.1/RW.4 Kuningan Timur, Kec. Setiabudi Jakarta Selatan",
    "lat": -6.239855114,
    "lng": 106.8337802,
    "latitude": -6.239855114,
    "longitude": 106.8337802,
    "email": "store.rsmedistra@familymartindonesia.com",
    "storePhone": "081114404881",
    "storeHead": "Ade Irma Juniarti",
    "areaManager": "Mohhamad Sofyan",
    "areaManagerEmail": "mohhamad.sofyan@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0600",
    "name": "SPBU BP RADIO DALAM",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Margaguna Raya No.4, RT.4/RW.11,Gandaria Utara, Kec. Kby. Baru, Jakarta Selatan",
    "lat": -6.263412839,
    "lng": 106.7872295,
    "latitude": -6.263412839,
    "longitude": 106.7872295,
    "email": "store.bpradiodalam@familymartindonesia.com",
    "storePhone": "081114432346",
    "storeHead": "Fikka Mayari Subakti",
    "areaManager": "Amir Ashari",
    "areaManagerEmail": "amir.ashari@familymartindonesia.com",
    "regionalManager": "Muhammad Esa Mulya Nugraha",
    "regionalManagerEmail": "esa.nugraha@familymartindonesia.com"
  },
  {
    "code": "0601",
    "name": "SAMANHUDI",
    "type": "CVS",
    "city": "Jakarta Pusat",
    "address": "Jl. H. Samanhudi No.63C RT 05 RW 05Pasar Baru, Kec. Sawah Besar, Jakarta Pusat",
    "lat": -6.159110168,
    "lng": 106.8368133,
    "latitude": -6.159110168,
    "longitude": 106.8368133,
    "email": "store.samanhudi@familymartindonesia.com",
    "storePhone": "081114404875",
    "storeHead": "Indah Suryani",
    "areaManager": "Arha Charisma Susila",
    "areaManagerEmail": "arha.susila@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0602",
    "name": "PUSAKA KENCANA",
    "type": "CVS",
    "city": "Tangerang Selatan",
    "address": "Jl. Pusaka Kencana No. 21 Blok A-8/21 Rawa Mekar Jaya, Kec. Serpong Tangerang Selatan - Banten",
    "lat": -6.314002361,
    "lng": 106.6832024,
    "latitude": -6.314002361,
    "longitude": 106.6832024,
    "email": "store.pusakakencana@familymartindonesia.com",
    "storePhone": "081114405173",
    "storeHead": "M. Irfan Supriadi",
    "areaManager": "Rozi Maiza Putra",
    "areaManagerEmail": "rozi.putra@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0603",
    "name": "LAPANGAN TEMBAK",
    "type": "CVS",
    "city": "Jakarta Timur",
    "address": "Jl. Raya Lapangan Tembak RT 03/RW 02 Blok E/2-E/3 Kel. Cibubur, Kec. Ciracas, Jakarta Timur",
    "lat": -6.349072102,
    "lng": 106.8765628,
    "latitude": -6.349072102,
    "longitude": 106.8765628,
    "email": "store.lapangantembak@familymartindonesia.com",
    "storePhone": "081111307248",
    "storeHead": "Muhammad Rahadatul Aisy Al Muzaki",
    "areaManager": "Reinaldi",
    "areaManagerEmail": "reinaldi@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0604",
    "name": "WR. SUPRATMAN CIPUTAT",
    "type": "CVS",
    "city": "Tangerang Selatan",
    "address": "Jl. W R Supratman RT 003/RW 004 Cemp. Putih Kec. Ciputat,Tangerang Selatan Banten",
    "lat": -6.303654243,
    "lng": 106.752941,
    "latitude": -6.303654243,
    "longitude": 106.752941,
    "email": "store.wrsupratmanciputat@familymartindonesia.com",
    "storePhone": "081114432356",
    "storeHead": "Elisa Safitri",
    "areaManager": "Ima Nur Aisyah",
    "areaManagerEmail": "ima.aisyah@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0605",
    "name": "PKP RAYA CIRACAS",
    "type": "CVS",
    "city": "Jakarta Timur",
    "address": "Jl. Raya Pkp No.9, RT.8/RW.8,  Klp. Dua Wetan, Kec. Ciracas,  Jakarta Timur",
    "lat": -6.339623146,
    "lng": 106.880593,
    "latitude": -6.339623146,
    "longitude": 106.880593,
    "email": "store.pkprayaciracas@familymartindonesia.com",
    "storePhone": "081114405169",
    "storeHead": "Dhio Syahrul Ramadhan Ardiansah",
    "areaManager": "Reinaldi",
    "areaManagerEmail": "reinaldi@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0606",
    "name": "WARAKAS",
    "type": "CVS",
    "city": "Jakarta Utara",
    "address": "Jl. Warakas Raya No.9A RT 001 RW 004 Warakas, Kec. Tanjung Priok Jakarta Utara, Jakarta",
    "lat": -6.118207654,
    "lng": 106.8808568,
    "latitude": -6.118207654,
    "longitude": 106.8808568,
    "email": "store.warakas@familymartindonesia.com",
    "storePhone": "081111307207",
    "storeHead": "Fauzi Arifin",
    "areaManager": "Retno Hayuning Tias",
    "areaManagerEmail": "retno.tias@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0607",
    "name": "SULTAN HASANUDIN",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Sultan Hasanudin No.52 RT 002 RW 002 Melawai, Kec. Kebayoran Baru Jakarta Selatan, Jakarta",
    "lat": -6.242589342,
    "lng": 106.8022037,
    "latitude": -6.242589342,
    "longitude": 106.8022037,
    "email": "store.sultanhasanudin@familymartindonesia.com",
    "storePhone": "081111307201",
    "storeHead": "Miftahul Jannah",
    "areaManager": "Poltak Boy Martins Ramayanto Siburian",
    "areaManagerEmail": "poltak.siburian@familymartindonesia.com",
    "regionalManager": "Muhammad Esa Mulya Nugraha",
    "regionalManagerEmail": "esa.nugraha@familymartindonesia.com"
  },
  {
    "code": "0608",
    "name": "OTISTA RAYA 2",
    "type": "CVS",
    "city": "Jakarta Timur",
    "address": "Jl. Otista Raya No. 60A, RT 003/RW 015 Bidara Cina, Kec. Jatinegara Jakarta Timur",
    "lat": -6.230549712,
    "lng": 106.8670187,
    "latitude": -6.230549712,
    "longitude": 106.8670187,
    "email": "store.otistaraya2@familymartindonesia.com",
    "storePhone": "081111307205",
    "storeHead": "Muhammad Fabbian Gandawijaya",
    "areaManager": "Ikhwan Nurfalah",
    "areaManagerEmail": "ikhwan.nurfalah@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0609",
    "name": "SORRENTO GADING SERPONG",
    "type": "CVS",
    "city": "Tangerang",
    "address": "Ruko Sorrento No 08-09 Jl. Ir. Soekarno, Gading Serpong Curug Sangereng, Kec. Kelapa Dua, Tangerang - Banten",
    "lat": -6.260059278,
    "lng": 106.6306562,
    "latitude": -6.260059278,
    "longitude": 106.6306562,
    "email": "store.sorrentoserpong@familymartindonesia.com",
    "storePhone": "081111314293",
    "storeHead": "Faradiba",
    "areaManager": "Vindia Wulandari",
    "areaManagerEmail": "vindia.wulandari@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0610",
    "name": "RANCAMAYA",
    "type": "CVS",
    "city": "Bogor",
    "address": "Marketing Gallery Rancamaya, Jl. Rancamaya Utama Ciawi, Kec. Bogor Selatan, Bogor Jawa Barat",
    "lat": -6.662375296,
    "lng": 106.8446552,
    "latitude": -6.662375296,
    "longitude": 106.8446552,
    "email": "store.rancamaya@familymartindonesia.com",
    "storePhone": "081114432354",
    "storeHead": "Ferdiansyah",
    "areaManager": "Yudi Lesmana",
    "areaManagerEmail": "yudi.lesmana@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0611",
    "name": "BANJAR WIJAYA AZORES",
    "type": "CVS",
    "city": "Tangerang",
    "address": "Jl. Wijaya Kusuma, Perum Banjar Wijaya Ruko Azores No.B7D/18-B7D/19, RT 003/RW017, Poris Plawad Indah, Kec.Cipondoh, Tangerang",
    "lat": -6.197079874,
    "lng": 106.6589347,
    "latitude": -6.197079874,
    "longitude": 106.6589347,
    "email": "store.wijayaazores@familymartindonesia.com",
    "storePhone": "081111311376",
    "storeHead": "Dani Kurniawan",
    "areaManager": "Ahmad Subhan Maulana",
    "areaManagerEmail": "ahmad.maulana@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0612",
    "name": "WARUNG BUNCIT",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Warung Buncit Raya 5, RT.4/RW.5,Kalibata Kec. Pancoran,Jakarta Selatan",
    "lat": -6.269276245,
    "lng": 106.831078,
    "latitude": -6.269276245,
    "longitude": 106.831078,
    "email": "store.warungbuncit@familymartindonesia.com",
    "storePhone": "081114432352",
    "storeHead": "Aditya Rachman Nugroho",
    "areaManager": "Fatmi Munajatul Inayah",
    "areaManagerEmail": "fatmi.inayah@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0614",
    "name": "RAJEG RAYA",
    "type": "CVS",
    "city": "Tangerang",
    "address": "Jl. Raya Rajeg No.13, SukamanahKec. Rajeg, Tangerang Banten",
    "lat": -6.125757077,
    "lng": 106.5262021,
    "latitude": -6.125757077,
    "longitude": 106.5262021,
    "email": "store.rajegraya@familymartindonesia.com",
    "storePhone": "081111304914",
    "storeHead": "Muhammad Nur Hidayah",
    "areaManager": "Muhammad Arif Ikhsandi",
    "areaManagerEmail": "muhammad.ikhsandi@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0615",
    "name": "PLUMPANG SEMPER",
    "type": "CVS",
    "city": "Jakarta Utara",
    "address": "Jl. Plumpang Semper No 16, RT.007/RW.012Tugu Utara, Kec. Koja, Jakarta Utara",
    "lat": -6.129102535,
    "lng": 106.9081342,
    "latitude": -6.129102535,
    "longitude": 106.9081342,
    "email": "store.plumpangsemper@familymartindonesia.com",
    "storePhone": "081111304916",
    "storeHead": "Ade Inawan",
    "areaManager": "Retno Hayuning Tias",
    "areaManagerEmail": "retno.tias@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0616",
    "name": "HONORIS RAYA",
    "type": "CVS",
    "city": "Tangerang",
    "address": "Jl. Honoris Raya No.RV 03-04, RT.008RW.002 Kelapa Indah, Kec. Tangerang, Tangerang - Banten",
    "lat": -6.207326178,
    "lng": 106.6387512,
    "latitude": -6.207326178,
    "longitude": 106.6387512,
    "email": "store.honorisraya@familymartindonesia.com",
    "storePhone": "081111307251",
    "storeHead": "Willyam Henry Fere Mansnandifu",
    "areaManager": "Ahmad Subhan Maulana",
    "areaManagerEmail": "ahmad.maulana@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0617",
    "name": "ABDUL FATAH CICERI",
    "type": "CVS",
    "city": "Serang",
    "address": "Jl. KH Abdul Fatah Hasan No.18, Ciceri Indah Sumurpecung, Kec. Serang, Serang - Banten",
    "lat": -6.122990306,
    "lng": 106.1723461,
    "latitude": -6.122990306,
    "longitude": 106.1723461,
    "email": "store.abdulciceri@familymartindonesia.com",
    "storePhone": "081111307716",
    "storeHead": "Muhamad Agus Indrawan",
    "areaManager": "Hikmatullah",
    "areaManagerEmail": "hikmatullah@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0618",
    "name": "TOLE ISKANDAR",
    "type": "CVS",
    "city": "Depok",
    "address": "Jl. Tole Iskandar No. 8, Kel. Sukmajaya, Kec. Sukmajaya, Depok - Jawa Barat",
    "lat": -6.404159576,
    "lng": 106.8402637,
    "latitude": -6.404159576,
    "longitude": 106.8402637,
    "email": "store.toleiskandar@familymartindonesia.com",
    "storePhone": "081111307708",
    "storeHead": "Yus Allimi",
    "areaManager": "David Nurrahman",
    "areaManagerEmail": "david.nurrahman@familymartindonesia.com",
    "regionalManager": "Ceacillia Rica Ekawati",
    "regionalManagerEmail": "cecillia.ekawati@familymartindonesia.com"
  },
  {
    "code": "0619",
    "name": "GONGSENG RAYA",
    "type": "CVS",
    "city": "Jakarta Timur",
    "address": "Jl. Gongseng Raya No 6, RT.8/RW.9, Baru, Kec. Pasar Rebo, Jakarta Timur",
    "lat": -6.326153782,
    "lng": 106.8521483,
    "latitude": -6.326153782,
    "longitude": 106.8521483,
    "email": "store.gonsengraya@familymartindonesia.com",
    "storePhone": "TBC",
    "storeHead": "Yudhitya Safira Anggraini",
    "areaManager": "Yohanes Supriyanto",
    "areaManagerEmail": "yohanes.supriyanto@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0620",
    "name": "KH MASUD TAMBUN",
    "type": "CVS",
    "city": "Bekasi",
    "address": "Jl. KH. Mas'ud RT 002 RW 005, Tridaya Sakti, Kec. Tambun Selatan, Bekasi - Jawa Barat",
    "lat": -6.25224013,
    "lng": 107.0769281,
    "latitude": -6.25224013,
    "longitude": 107.0769281,
    "email": "store.khmasudtambun@familymartindonesia.com",
    "storePhone": "081111307710",
    "storeHead": "Tetty Nurhalizah Pinem",
    "areaManager": "Indah Sari Safitry",
    "areaManagerEmail": "indah.safitry@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0621",
    "name": "KALISARI",
    "type": "CVS",
    "city": "Jakarta Timur",
    "address": "Jl. Kalisari No.23 RT 011/RW 002, Kalisari Kec. Pasar Rebo, Jakarta Timur",
    "lat": -6.337009162,
    "lng": 106.8556401,
    "latitude": -6.337009162,
    "longitude": 106.8556401,
    "email": "store.kalisari@familymartindonesia.com",
    "storePhone": "081111309315",
    "storeHead": "Muhammad Rafliansyah",
    "areaManager": "Reinaldi",
    "areaManagerEmail": "reinaldi@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0622",
    "name": "TOMANG RAYA 2",
    "type": "Famisuper",
    "city": "Jakarta Barat",
    "address": "Jl. Tomang Raya No.40B, RT.1/RW.3,Jatipulo Kec. Palmerah,Jakarta Barat",
    "lat": -6.176424359,
    "lng": 106.8014355,
    "latitude": -6.176424359,
    "longitude": 106.8014355,
    "email": "store.tomangraya2@familymartindonesia.com",
    "storePhone": "081111333046",
    "storeHead": "Dina Wahyuningsih",
    "areaManager": "Satrio Handoyo",
    "areaManagerEmail": "satrio.handoyo@familymartindonesia.com",
    "regionalManager": "Sariyo, SS",
    "regionalManagerEmail": "sariyo@familymartindonesia.com"
  },
  {
    "code": "0623",
    "name": "CIPAYUNG JAYA DEPOK",
    "type": "CVS",
    "city": "Depok",
    "address": "Jl. Raya Cipayung No.19, RT 001/RW 001 Cipayung Jaya, Kec. Cipayung,  Depok - Jawa Barat",
    "lat": -6.429012811,
    "lng": 106.7964132,
    "latitude": -6.429012811,
    "longitude": 106.7964132,
    "email": "store.cipayungdepok@familymartindonesia.com",
    "storePhone": "081111307712",
    "storeHead": "Adela Ananda Putri",
    "areaManager": "David Nurrahman",
    "areaManagerEmail": "david.nurrahman@familymartindonesia.com",
    "regionalManager": "Ceacillia Rica Ekawati",
    "regionalManagerEmail": "cecillia.ekawati@familymartindonesia.com"
  },
  {
    "code": "0624",
    "name": "CIMANGGIS",
    "type": "CVS",
    "city": "Depok",
    "address": "Jl. Raya Jakarta-Bogor KM 31 No 8C-8D Cisalak, Kec. Sukmajaya, Depok - Jawa Barat",
    "lat": -6.375939832,
    "lng": 106.8632977,
    "latitude": -6.375939832,
    "longitude": 106.8632977,
    "email": "store.cimanggis@familymartindonesia.com",
    "storePhone": "081111311374",
    "storeHead": "Natasya Syahwa Sabilillah",
    "areaManager": "David Nurrahman",
    "areaManagerEmail": "david.nurrahman@familymartindonesia.com",
    "regionalManager": "Ceacillia Rica Ekawati",
    "regionalManagerEmail": "cecillia.ekawati@familymartindonesia.com"
  },
  {
    "code": "0625",
    "name": "SIAGA RAYA PEJATEN",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Siaga Raya No.6, RT 014/RW003, Pejaten Barat, Kec. Pasar Minggu, Jakarta Selatan",
    "lat": -6.273705354,
    "lng": 106.839589,
    "latitude": -6.273705354,
    "longitude": 106.839589,
    "email": "store.siagaraya@familymartindonesia.com",
    "storePhone": "081111309313",
    "storeHead": "Abdul Majid",
    "areaManager": "Fatmi Munajatul Inayah",
    "areaManagerEmail": "fatmi.inayah@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0626",
    "name": "GANDARIA",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. KH. Moh Syafi'i Hadzami No 70, RT07/RW06 Kebayoran Lama Utara, Kec. Kebayoran Lama Jakarta Selatan",
    "lat": -6.245821258135912,
    "lng": 106.78337548114726,
    "latitude": -6.245821258135912,
    "longitude": 106.78337548114726,
    "email": "store.gandaria@familymartindonesia.com",
    "storePhone": "TBC",
    "storeHead": "",
    "areaManager": "Amir Ashari",
    "areaManagerEmail": "amir.ashari@familymartindonesia.com",
    "regionalManager": "Muhammad Esa Mulya Nugraha",
    "regionalManagerEmail": "esa.nugraha@familymartindonesia.com"
  },
  {
    "code": "0627",
    "name": "SPBU PERTAMINA BOJONG GEDE",
    "type": "CVS",
    "city": "Bogor",
    "address": "JI. Raya Bojong Gede, Bojonggede, Kec. Bojonggede, Bogor - Jawa Barat",
    "lat": -6.48290185,
    "lng": 106.8004264,
    "latitude": -6.48290185,
    "longitude": 106.8004264,
    "email": "store.spbupertaminabojong@familymartindonesia.com",
    "storePhone": "081111309311",
    "storeHead": "Nur Azizah",
    "areaManager": "Perdiyansah",
    "areaManagerEmail": "perdiyansah@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0628",
    "name": "MERDEKA RAYA",
    "type": "CVS",
    "city": "Tangerang",
    "address": "Jl. Raya Merdeka, RT 002 RW 003, Pabuaran Kec. Karawaci, Tangerang Banten",
    "lat": -6.183387146144178,
    "lng": 106.61953749599569,
    "latitude": -6.183387146144178,
    "longitude": 106.61953749599569,
    "email": "store.merdekaraya@familymartindonesia.com",
    "storePhone": "081111333062",
    "storeHead": "",
    "areaManager": "Ahmad Subhan Maulana",
    "areaManagerEmail": "ahmad.maulana@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0629",
    "name": "PONDOK CABE",
    "type": "CVS",
    "city": "Tangerang Selatan",
    "address": "Jl. Pd. Cabe Raya No. 40, Pd. Cabe Udik, Kec. Pamulang, Tangerang Selatan - Banten",
    "lat": -6.346529285,
    "lng": 106.7522644,
    "latitude": -6.346529285,
    "longitude": 106.7522644,
    "email": "store.pondokcabe@familymartindonesia.com",
    "storePhone": "081111307706",
    "storeHead": "Herlina Salmawati",
    "areaManager": "Rozi Maiza Putra",
    "areaManagerEmail": "rozi.putra@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0630",
    "name": "MERPATI RAYA",
    "type": "CVS",
    "city": "Tangerang Selatan",
    "address": "Jl. Merpati Raya No.53, Sawah Lama, Kec. Ciputat, Tangerang Selatan - Banten",
    "lat": -6.303120192,
    "lng": 106.7198378,
    "latitude": -6.303120192,
    "longitude": 106.7198378,
    "email": "store.merpatiraya@familymartindonesia.com",
    "storePhone": "TBC",
    "storeHead": "Kiranti Widya Gustiani",
    "areaManager": "Ima Nur Aisyah",
    "areaManagerEmail": "ima.aisyah@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0631",
    "name": "KAPTEN YUSUF",
    "type": "CVS",
    "city": "Bogor",
    "address": "Jl. Kapten Yusuf No.17, RT.02/RW.01, Cikaret, Kec. Bogor Selatan, Bogor - Jawa Barat",
    "lat": -6.6132422477005335,
    "lng": 106.789120448571,
    "latitude": -6.6132422477005335,
    "longitude": 106.789120448571,
    "email": "store.kaptenyusuf@familymartindonesia.com",
    "storePhone": "081111317866",
    "storeHead": "",
    "areaManager": "Yudi Lesmana",
    "areaManagerEmail": "yudi.lesmana@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0632",
    "name": "DEWI SARTIKA CIPUTAT",
    "type": "CVS",
    "city": "Tangerang Selatan",
    "address": "Jl Dewi Sartika No.183, RT.01/RW.04 Cipayung Ciputat,  Tangerang Selatan - Banten",
    "lat": -6.319269667920515,
    "lng": 106.7463330363739,
    "latitude": -6.319269667920515,
    "longitude": 106.7463330363739,
    "email": "store.dewisartikaciputat@familymartindonesia.com",
    "storePhone": "081111333054",
    "storeHead": "Firman Juliandri Tambun",
    "areaManager": "Rozi Maiza Putra",
    "areaManagerEmail": "rozi.putra@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0633",
    "name": "BUDI RAYA KEMANGGISAN 2",
    "type": "CVS",
    "city": "Jakarta Barat",
    "address": "Jl. Budi Raya No.3B-3C, RT.1/RW.9 Kemanggisan, Kec. Palmerah, Jakarta Barat",
    "lat": -6.192846504,
    "lng": 106.7823832,
    "latitude": -6.192846504,
    "longitude": 106.7823832,
    "email": "store.budikemanggisan2@familymartindonesia.com",
    "storePhone": "TBC",
    "storeHead": "Rindiyati",
    "areaManager": "Abdul Khair",
    "areaManagerEmail": "abdul.khair@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0634",
    "name": "PAHLAWAN BOGOR",
    "type": "CVS",
    "city": "Bogor",
    "address": "Jl. Pahlawan 129, RT.04/RW.07 Bondongan, Kec. Bogor Selatan,  Bogor - Jawa Barat",
    "lat": -6.613111221693472,
    "lng": 106.80307089089555,
    "latitude": -6.613111221693472,
    "longitude": 106.80307089089555,
    "email": "store.pahlawanbgr@familymartindonesia.com",
    "storePhone": "081111333050",
    "storeHead": "",
    "areaManager": "Yudi Lesmana",
    "areaManagerEmail": "yudi.lesmana@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0635",
    "name": "MARDANI RAYA",
    "type": "CVS",
    "city": "Jakarta Pusat",
    "address": "Jl. Mardani Raya No.31 RT.11/RW.9 Johar Baru Kec. Johar Baru, Jakarta Pusat",
    "lat": -6.187214722091238,
    "lng": 106.86340678028742,
    "latitude": -6.187214722091238,
    "longitude": 106.86340678028742,
    "email": "store.mardaniraya@familymartindonesia.com",
    "storePhone": "081111333044",
    "storeHead": "Sarikun",
    "areaManager": "Taufiq Qurohman",
    "areaManagerEmail": "taufiq.qurohman@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0636",
    "name": "SPBU PERTAMINA CILEDUG",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Ciledug Raya, RT.2/RW.4 Petukangan Selatan, Kec. Pesanggrahan Jakarta Selatan",
    "lat": -6.236953696,
    "lng": 106.7528896,
    "latitude": -6.236953696,
    "longitude": 106.7528896,
    "email": "store.spbupertaminaciledug@familymartindonesia.com",
    "storePhone": "081111317864",
    "storeHead": "Nasjwa Risqi Anjani",
    "areaManager": "Aisyah",
    "areaManagerEmail": "aisyah@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0637",
    "name": "IMAM BONJOL",
    "type": "CVS",
    "city": "Tangerang",
    "address": "Jl. Imam Bonjol, RT.002/RW.004, Kel. Karawaci Kec. Karawaci, Tangerang - Banten",
    "lat": -6.180632142828803,
    "lng": 106.62675133777296,
    "latitude": -6.180632142828803,
    "longitude": 106.62675133777296,
    "email": "store.imambonjol@familymartindonesia.com",
    "storePhone": "081111333052",
    "storeHead": "Yurista Nanda",
    "areaManager": "Ahmad Subhan Maulana",
    "areaManagerEmail": "ahmad.maulana@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0638",
    "name": "BABELAN RAYA",
    "type": "CVS",
    "city": "Bekasi",
    "address": "Jl. Raya Babelan No.23 RT 08/02, Babelan Kota Kec. Babelan, Kabupaten Bekasi Jawa Barat",
    "lat": -6.170716079287467,
    "lng": 107.04595853773831,
    "latitude": -6.170716079287467,
    "longitude": 107.04595853773831,
    "email": "store.babelanraya@familymartindonesia.com",
    "storePhone": "081111333060",
    "storeHead": "",
    "areaManager": "Muhamad Angkih Maulana",
    "areaManagerEmail": "muhamad.maulana@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0639",
    "name": "H. BAPING LABSCHOOL",
    "type": "CVS",
    "city": "Jakarta Timur",
    "address": "Jl. H. Baping No.34, RT.12/RW.4, Ciracas Kec. Ciracas, Jakarta Timur Jakarta",
    "lat": -6.315479334,
    "lng": 106.8734775,
    "latitude": -6.315479334,
    "longitude": 106.8734775,
    "email": "store.bapinglabschool@familymartindonesia.com",
    "storePhone": "081111311372",
    "storeHead": "Andhika Ramadhan Nugroho",
    "areaManager": "Reinaldi",
    "areaManagerEmail": "reinaldi@familymartindonesia.com",
    "regionalManager": "Yosua Frederick L",
    "regionalManagerEmail": "yosua.frederick@familymartindonesia.com"
  },
  {
    "code": "0640",
    "name": "KH ABDUL LATIF",
    "type": "CVS",
    "city": "Serang",
    "address": "Jl. Kyai H. Abdul Latif II, RT 04/RW 10, Cimuncang, Kec. Serang, Serang - Banten",
    "lat": -6.11439071,
    "lng": 106.1662207,
    "latitude": -6.11439071,
    "longitude": 106.1662207,
    "email": "store.khabdullatif@familymartindonesia.com",
    "storePhone": "TBC",
    "storeHead": "Amellia",
    "areaManager": "Hikmatullah",
    "areaManagerEmail": "hikmatullah@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0641",
    "name": "KI HAJAR DEWANTARA",
    "type": "CVS",
    "city": "Bekasi",
    "address": "Jl. Ki Hajar Dewantara No.38 RT 09 RW 01 Karangasih, Kec. Cikarang Utara, Bekasi Jawa Barat",
    "lat": -6.25084528196859,
    "lng": 107.15815886802169,
    "latitude": -6.25084528196859,
    "longitude": 107.15815886802169,
    "email": "store.kihajardewantara@familymartindonesia.com",
    "storePhone": "TBC",
    "storeHead": "",
    "areaManager": "Rani Citra Dewi",
    "areaManagerEmail": "rani.dewi@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0642",
    "name": "MERUYUNG DEPOK 2",
    "type": "CVS",
    "city": "Depok",
    "address": "Jl. Limo Raya No.56, RT 01/RW 07, Meruyung, Kec. Limo, Depok - Jawa Barat",
    "lat": -6.3723723599095585,
    "lng": 106.77253973785065,
    "latitude": -6.3723723599095585,
    "longitude": 106.77253973785065,
    "email": "store.meruyungdepok2@familymartindonesia.com",
    "storePhone": "TBC",
    "storeHead": "",
    "areaManager": "Rhobbyatin Muhlida",
    "areaManagerEmail": "rhobbyatin.muhlida@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0643",
    "name": "TB SIMATUPANG",
    "type": "CVS",
    "city": "Jakarta Timur",
    "address": "Jl. TB Simatupang No.22, RT.09/RW.3, Rambutan Kec. Ciracas, Jakarta Timur Jakarta",
    "lat": -6.307581004629301,
    "lng": 106.87406103111792,
    "latitude": -6.307581004629301,
    "longitude": 106.87406103111792,
    "email": "store.tbsimatupang@familymartindonesia.com",
    "storePhone": "081111333042",
    "storeHead": "Hamidah Zahra",
    "areaManager": "Yohanes Supriyanto",
    "areaManagerEmail": "yohanes.supriyanto@familymartindonesia.com",
    "regionalManager": "Yohanes Supriyanto",
    "regionalManagerEmail": "yohanes.supriyanto@familymartindonesia.com"
  },
  {
    "code": "0644",
    "name": "BALARAJA",
    "type": "CVS",
    "city": "Tangerang",
    "address": "Jl. Raya Serang KM 24,RT 05/RW 02 Kec. Balaraja, Kab. Tangerang Banten",
    "lat": -6.195802633458875,
    "lng": 106.45898095117464,
    "latitude": -6.195802633458875,
    "longitude": 106.45898095117464,
    "email": "store.balaraja@familymartindonesia.com",
    "storePhone": "TBC",
    "storeHead": "",
    "areaManager": "Hikmatullah",
    "areaManagerEmail": "hikmatullah@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0645",
    "name": "DURI KOSAMBI RAYA",
    "type": "CVS",
    "city": "Jakarta Barat",
    "address": "Jl. Raya Duri Kosambi, RT.3/RW.7, Duri Kosambi, Kec. Cengkareng, Jakarta Barat",
    "lat": -6.164784623728779,
    "lng": 106.72528893243307,
    "latitude": -6.164784623728779,
    "longitude": 106.72528893243307,
    "email": "store.durikosambi@familymartindonesia.com",
    "storePhone": "081111333064",
    "storeHead": "",
    "areaManager": "Muhamad Ismail",
    "areaManagerEmail": "muhamad.ismail@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0647",
    "name": "CEGER RAYA 2",
    "type": "CVS",
    "city": "Tangerang Selatan",
    "address": "Jl. Ceger Raya No.23, RT.12/RW.03, Pd. Betung Kec. Pd. Aren, Tangerang Banten",
    "lat": -6.2598827412055424,
    "lng": 106.7468969164555,
    "latitude": -6.2598827412055424,
    "longitude": 106.7468969164555,
    "email": "store.cegerraya2@familymartindonesia.com",
    "storePhone": "TBC",
    "storeHead": "",
    "areaManager": "Alvi Naldi",
    "areaManagerEmail": "alvi.naldi@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0649",
    "name": "LETJEN S. PARMAN",
    "type": "CVS",
    "city": "Jakarta Barat",
    "address": "Jl. Letjen S. Parman No.Kav. 110A, RT.1/RW.7 Tomang, Kec. Grogol petamburan Jakarta Barat",
    "lat": -6.174475672249692,
    "lng": 106.7919343347701,
    "latitude": -6.174475672249692,
    "longitude": 106.7919343347701,
    "email": "store.letjensparman@familymartindonesia.com",
    "storePhone": "TBC",
    "storeHead": "",
    "areaManager": "Muhammad Fadil",
    "areaManagerEmail": "muhammad.fadil@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0650",
    "name": "RUKO 1000",
    "type": "CVS",
    "city": "Jakarta Barat",
    "address": "Komplek Perum Taman Palem Lestari Blok U No.27-28 Cengkareng Barat, Kec. Cengkareng, Jakarta Barat",
    "lat": -6.134848470410905,
    "lng": 106.72899397232814,
    "latitude": -6.134848470410905,
    "longitude": 106.72899397232814,
    "email": "store.ruko1000@familymartindonesia.com",
    "storePhone": "081114620382",
    "storeHead": "",
    "areaManager": "Kurnia Romadhoni",
    "areaManagerEmail": "kurnia.romadhoni@familymartindonesia.com",
    "regionalManager": "Variz Nurhalifah",
    "regionalManagerEmail": "variz.nurhalifah@familymartindonesia.com"
  },
  {
    "code": "0654",
    "name": "MOH KAHFI 2",
    "type": "CVS",
    "city": "Jakarta Selatan",
    "address": "Jl. Moch. Kahfi II, RT.2/RW.1, Srengseng Sawah, Kec. Jagakarsa, Jakarta Selatan",
    "lat": -6.334027075042498,
    "lng": 106.83281994356368,
    "latitude": -6.334027075042498,
    "longitude": 106.83281994356368,
    "email": "store.mohkahfi2@familymartindonesia.com",
    "storePhone": "TBC",
    "storeHead": "",
    "areaManager": "Mochamad Ahmadi",
    "areaManagerEmail": "mochamad.ahmadi@familymartindonesia.com",
    "regionalManager": "Ceacillia Rica Ekawati",
    "regionalManagerEmail": "cecillia.ekawati@familymartindonesia.com"
  },
  {
    "code": "0655",
    "name": "GRAHA PRIMA",
    "type": "CVS",
    "city": "Bekasi",
    "address": "Jl. Graha Prima Raya, Perum Graha Prima, EA/18 RT07/RW 16, Mangunjaya, Tambun Selatan, Bekasi Jawa Barat",
    "lat": -6.224965734219072,
    "lng": 107.06043465889529,
    "latitude": -6.224965734219072,
    "longitude": 107.06043465889529,
    "email": "store.grahaprima@familymartindonesia.com",
    "storePhone": "081114640917",
    "storeHead": "",
    "areaManager": "Indah Sari Safitry",
    "areaManagerEmail": "indah.safitry@familymartindonesia.com",
    "regionalManager": "Novendi Irmanto",
    "regionalManagerEmail": "novendi.irmanto@familymartindonesia.com"
  },
  {
    "code": "0656",
    "name": "SLIPI KEMANGGISAN",
    "type": "CVS",
    "city": "Jakarta Barat",
    "address": "Jl. Kemanggisan Utama Raya, RT 001 RW 02, Kelurahan Kemanggisan Kec. Pal Merah, Jakarta Barat",
    "lat": -6.1899050778964435,
    "lng": 106.79458332199653,
    "latitude": -6.1899050778964435,
    "longitude": 106.79458332199653,
    "email": "store.slipikemanggisan@familymartindonesia.com",
    "storePhone": "081111324347",
    "storeHead": "",
    "areaManager": "Abdul Khair",
    "areaManagerEmail": "abdul.khair@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0657",
    "name": "RADAR AURI",
    "type": "CVS",
    "city": "Depok",
    "address": "Jl. Radar AURI No.15, RT 003/RW 009, Mekarsari, Kec. Cimanggis, Depok - Jawa Barat",
    "lat": -6.37238666772709,
    "lng": 106.8718623369588,
    "latitude": -6.37238666772709,
    "longitude": 106.8718623369588,
    "email": "store.radarauri@familymartindonesia.com",
    "storePhone": "081114640926",
    "storeHead": "",
    "areaManager": "David Nurrahman",
    "areaManagerEmail": "david.nurrahman@familymartindonesia.com",
    "regionalManager": "Ceacillia Rica Ekawati",
    "regionalManagerEmail": "cecillia.ekawati@familymartindonesia.com"
  },
  {
    "code": "0658",
    "name": "GATOT SUBROTO",
    "type": "CVS",
    "city": "Tangerang",
    "address": "Jl. Raya Gatot Soebroto No.9, RT/RW 002 /001 Tanah Merah, Kec. Sepatan Timur, Tangerang Banten",
    "lat": -6.120169401006797,
    "lng": 106.59360382065098,
    "latitude": -6.120169401006797,
    "longitude": 106.59360382065098,
    "email": "store.gatotsubroto@familymartindonesia.com",
    "storePhone": "081114640911",
    "storeHead": "",
    "areaManager": "Hikmatullah",
    "areaManagerEmail": "hikmatullah@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0659",
    "name": "KRAGILAN",
    "type": "CVS",
    "city": "Serang",
    "address": "Jl. Raya Serang - Jakarta RT/RT 004 /005, Kragilan Kec. Kragilan, Serang Banten",
    "lat": -6.1400004703130096,
    "lng": 106.28851779922832,
    "latitude": -6.1400004703130096,
    "longitude": 106.28851779922832,
    "email": "store.kragilan@familymartindonesia.com",
    "storePhone": "TBC",
    "storeHead": "",
    "areaManager": "Hikmatullah",
    "areaManagerEmail": "hikmatullah@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0660",
    "name": "PEMDA TIGARAKSA",
    "type": "CVS",
    "city": "Tangerang",
    "address": "Jl. Pemda Tigaraksa, Sukamulya, Kec. Cikupa, Tangerang - Banten",
    "lat": -6.230949593187932,
    "lng": 106.50144675012614,
    "latitude": -6.230949593187932,
    "longitude": 106.50144675012614,
    "email": "store.pemdatigaraksa@familymartindonesia.com",
    "storePhone": "081114628868",
    "storeHead": "",
    "areaManager": "Hikmatullah",
    "areaManagerEmail": "hikmatullah@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0661",
    "name": "KEBON JERUK RAYA",
    "type": "CVS",
    "city": "Jakarta Barat",
    "address": "Jl. Raya Kb. Jeruk No.6, RT.3/RW.2, Kb. Jeruk, Kec. Kebon Jeruk, Jakarta Barat",
    "lat": -6.197768461041057,
    "lng": 106.77249873397729,
    "latitude": -6.197768461041057,
    "longitude": 106.77249873397729,
    "email": "store.kebonjerukraya@familymartindonesia.com",
    "storePhone": "081114640923",
    "storeHead": "",
    "areaManager": "Abdul Khair",
    "areaManagerEmail": "abdul.khair@familymartindonesia.com",
    "regionalManager": "Dedy Robertus",
    "regionalManagerEmail": "dedy.robertus@familymartindonesia.com"
  },
  {
    "code": "0663",
    "name": "PINANG KUNCIRAN",
    "type": "CVS",
    "city": "Tangerang",
    "address": "Jl. Pinang-Kunciran, RT.004/RW.001  Pinang, Kec. Pinang, Tangerang - Banten",
    "lat": -6.214827616531605,
    "lng": 106.68338168910891,
    "latitude": -6.214827616531605,
    "longitude": 106.68338168910891,
    "email": "store.pinangkunciran@familymartindonesia.com",
    "storePhone": "081114627706",
    "storeHead": "",
    "areaManager": "Aisyah",
    "areaManagerEmail": "aisyah@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0665",
    "name": "WR SUPRATMAN 2 CIPUTAT",
    "type": "CVS",
    "city": "Tangerang Selatan",
    "address": "Jl. Wr. Supratman, Cemp. Putih, Kec. Ciputat Timur Tangerang Selatan Banten",
    "lat": -6.2928817399823895,
    "lng": 106.74652365220868,
    "latitude": -6.2928817399823895,
    "longitude": 106.74652365220868,
    "email": "store.wrsupratman2@familymartindonesia.com",
    "storePhone": "081114640920",
    "storeHead": "",
    "areaManager": "Ima Nur Aisyah",
    "areaManagerEmail": "ima.aisyah@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "0667",
    "name": "HASYIM ASHARI 2 CIPONDOH",
    "type": "CVS",
    "city": "Tangerang",
    "address": "Jl. KH. Hasyim Ashari No.20, RT.002 RW.005 Buaran Indah, Kec. Tangerang, Tangerang Banten",
    "lat": -6.185821844398706,
    "lng": 106.65429559170178,
    "latitude": -6.185821844398706,
    "longitude": 106.65429559170178,
    "email": "store.hasyimashari2cipondoh@familymartindonesia.com",
    "storePhone": "081114640908",
    "storeHead": "",
    "areaManager": "Ahmad Subhan Maulana",
    "areaManagerEmail": "ahmad.maulana@familymartindonesia.com",
    "regionalManager": "Suryadi",
    "regionalManagerEmail": "suryadi.yadel@familymartindonesia.com"
  },
  {
    "code": "0670",
    "name": "PAGELARANG SETU",
    "type": "CVS",
    "city": "Jakarta Timur",
    "address": "Jl. Pagelarang No.78, RT.3/RW.1, Setu Kec. Cipayung, Jakarta Timur",
    "lat": -6.303748574268015,
    "lng": 106.91752773788183,
    "latitude": -6.303748574268015,
    "longitude": 106.91752773788183,
    "email": "store.pagelarangsetu@familymartindonesia.com",
    "storePhone": "081114628872",
    "storeHead": "",
    "areaManager": "M Rizki Dharma Subagja",
    "areaManagerEmail": "m.subagja@familymartindonesia.com",
    "regionalManager": "Bryan Charles Rondonuwu",
    "regionalManagerEmail": "bryan.rondonuwu@familymartindonesia.com"
  },
  {
    "code": "0675",
    "name": "CIPONDOH RAYA",
    "type": "CVS",
    "city": "Tangerang",
    "address": "Jl. Raya Cipondoh, RT.007/RW.002 Sudimara Pinang, Kec. Pinang, Tangerang Banten",
    "lat": -6.222534073157772,
    "lng": 106.69471585358043,
    "latitude": -6.222534073157772,
    "longitude": 106.69471585358043,
    "email": "store.cipondohraya@familymartindonesia.com",
    "storePhone": "081114627706",
    "storeHead": "",
    "areaManager": "Aisyah",
    "areaManagerEmail": "aisyah@familymartindonesia.com",
    "regionalManager": "Bop Yacobis Yoseph",
    "regionalManagerEmail": "bop.yoseph@familymartindonesia.com"
  },
  {
    "code": "2102",
    "name": "TUNJUNGAN SURABAYA",
    "type": "CVS",
    "city": "Surabaya",
    "address": "Jl. Tunjungan No.33, Kel. Genteng, Kec. Genteng, Surabaya",
    "lat": -7.25791,
    "lng": 112.73839,
    "latitude": -7.25791,
    "longitude": 112.73839,
    "email": "store.tunjungan@familymartindonesia.com",
    "storePhone": "081112546445",
    "storeHead": "Muhammad Dodik Syahril",
    "areaManager": "Latifatul Reskia",
    "areaManagerEmail": "latifatul.reskia@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2103",
    "name": "PETRA SURABAYA",
    "type": "CVS",
    "city": "Surabaya",
    "address": "The Square Petra, Jl Siwalankerto 146-148 RT.004/005,  pp Siwalankerto, Wonocolo, Surabaya 60236",
    "lat": -7.33861,
    "lng": 112.73757,
    "latitude": -7.33861,
    "longitude": 112.73757,
    "email": "store.petra@familymartindonesia.com",
    "storePhone": "081119297753",
    "storeHead": "Andhika Firmansyah Panji Angkasa",
    "areaManager": "Mochamad Maulana",
    "areaManagerEmail": "mochamad.maulana@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2104",
    "name": "T1 BANDARA JUANDA SURABAYA",
    "type": "Airport",
    "city": "Surabaya",
    "address": "Lobby Kedatangan Domestik T1, Jl. Ir. H. Juanda, Betro, Kec. Sedati, Kabupaten Sidoarjo, Jawa Timur, 61253",
    "lat": -7.37444,
    "lng": 112.79559,
    "latitude": -7.37444,
    "longitude": 112.79559,
    "email": "store.bandarajuanada@familymartindonesia.com",
    "storePhone": "081119297750",
    "storeHead": "Ahmad Anuar Alhaikal Pramanda",
    "areaManager": "Alek Wihandoyo",
    "areaManagerEmail": "alek.wihandoyo@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2105",
    "name": "EMBONG SURABAYA",
    "type": "CVS",
    "city": "Surabaya",
    "address": "Jl. Embong Malang No.67 B&C, Kedungdoro, Kec. Tegalsari, Surabaya, Jawa Timur",
    "lat": -7.2596429918271514,
    "lng": 112.73596901447061,
    "latitude": -7.2596429918271514,
    "longitude": 112.73596901447061,
    "email": "store.embong@familymartindonesia.com",
    "storePhone": "081119297751",
    "storeHead": "Rahmad Fauzan",
    "areaManager": "Latifatul Reskia",
    "areaManagerEmail": "latifatul.reskia@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2106",
    "name": "MULYOSARI RAYA",
    "type": "Housing",
    "city": "Surabaya",
    "address": "Jl. Raya Mulyosari No.155, RT.009/RW02. Kel. Kalisari, Kec. Mulyorejo, Surabaya, Jawa Timur, 60112",
    "lat": -7.269249976836266,
    "lng": 112.79677545810186,
    "latitude": -7.269249976836266,
    "longitude": 112.79677545810186,
    "email": "store.mulyosari@familymartindonesia.com",
    "storePhone": "081119297752",
    "storeHead": "Nashirudin Fadhil",
    "areaManager": "Yenfriza Indra Prabastian",
    "areaManagerEmail": "yenfriza.prabastian@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2107",
    "name": "TENGGILIS MEJOYO",
    "type": "CVS",
    "city": "Surabaya",
    "address": "JL. Tenggilis Mejoyo G No.8, Kali Rungkut, Rungkut, Surabaya 60293",
    "lat": -7.32054,
    "lng": 112.76351,
    "latitude": -7.32054,
    "longitude": 112.76351,
    "email": "store.tenggilismejoyo@familymartindonesia.com",
    "storePhone": "081119297751",
    "storeHead": "Riski Apriyanto",
    "areaManager": "Yenfriza Indra Prabastian",
    "areaManagerEmail": "yenfriza.prabastian@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2108",
    "name": "DHARMAHUSADA SURABAYA",
    "type": "CVS",
    "city": "Surabaya",
    "address": "Jl. Dharmahusada No.207, Kel. Mojo, Kec. Gubeng Surabaya 60285",
    "lat": -7.26777,
    "lng": 112.77269,
    "latitude": -7.26777,
    "longitude": 112.77269,
    "email": "store.dharmahusada@familymartindonesia.com",
    "storePhone": "081110512154",
    "storeHead": "Denny Ramadan",
    "areaManager": "Yenfriza Indra Prabastian",
    "areaManagerEmail": "yenfriza.prabastian@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2111",
    "name": "JEMURSARI RAYA",
    "type": "CVS",
    "city": "Surabaya",
    "address": "Jl. Jemursari Raya 122, Jemur Wonosari, Kec. Wonocolo Surabaya 60237, Jawa Timur",
    "lat": -7.321238334761445,
    "lng": 112.74556819140446,
    "latitude": -7.321238334761445,
    "longitude": 112.74556819140446,
    "email": "store.jemursari@familymartindonesia.com",
    "storePhone": "081190018265",
    "storeHead": "Ayu Nurilah Isnaini",
    "areaManager": "Mochamad Maulana",
    "areaManagerEmail": "mochamad.maulana@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2112",
    "name": "GRAHA PENA SURABAYA",
    "type": "CVS",
    "city": "Surabaya",
    "address": "Kompleks Perkantoran Graha Pena Jawa Pos Unit A Jl. Ahmad Yani No. 88, Surabaya 60231",
    "lat": -7.31966,
    "lng": 112.73252,
    "latitude": -7.31966,
    "longitude": 112.73252,
    "email": "store.grahapena@familymartindonesia.com",
    "storePhone": "081112507158",
    "storeHead": "Mey Ratna Della",
    "areaManager": "Mochamad Maulana",
    "areaManagerEmail": "mochamad.maulana@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2113",
    "name": "NGAGEL JAYA",
    "type": "CVS",
    "city": "Surabaya",
    "address": "Jl. Ngagel Jaya Utara No. 44 RT.001/RW.03, Pucang Sewu, Kec. Gubeng, Surabaya",
    "lat": -7.28907,
    "lng": 112.75597,
    "latitude": -7.28907,
    "longitude": 112.75597,
    "email": "store.ngageljaya@familymartindonesia.com",
    "storePhone": "081110518729",
    "storeHead": "Febi Amy Dwi Tara",
    "areaManager": "Latifatul Reskia",
    "areaManagerEmail": "latifatul.reskia@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2114",
    "name": "UNAIR SURABAYA",
    "type": "Office",
    "city": "Surabaya",
    "address": "Kampus B Universitas Airlangga, Jl. Airlangga No.4-6, Kec. Gubeng, Kota Surabaya 60115",
    "lat": -7.272101570611756,
    "lng": 112.76029830674666,
    "latitude": -7.272101570611756,
    "longitude": 112.76029830674666,
    "email": "store.unair@familymartindonesia.com",
    "storePhone": "081110520226",
    "storeHead": "Agus Wahyudi",
    "areaManager": "Yenfriza Indra Prabastian",
    "areaManagerEmail": "yenfriza.prabastian@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2115",
    "name": "DARMO PERMAI",
    "type": "CVS",
    "city": "Surabaya",
    "address": "Jl. Raya Darmo Permai I No.88 Kel. Sonokwijenan, Kec. Sukomanunggal Surabaya 60226",
    "lat": -7.28102,
    "lng": 112.69728,
    "latitude": -7.28102,
    "longitude": 112.69728,
    "email": "store.darmopermai@familymartindonesia.com",
    "storePhone": "081110506756",
    "storeHead": "Nirmala Kusuma Wardani",
    "areaManager": "Latifatul Reskia",
    "areaManagerEmail": "latifatul.reskia@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2116",
    "name": "RUNGKUT MADYA",
    "type": "CVS",
    "city": "Surabaya",
    "address": "Jl. Rungkut Madya No.83, Rungkut Kidul, Kec. Rungkut, Surabaya 60293",
    "lat": -7.33099,
    "lng": 112.77834,
    "latitude": -7.33099,
    "longitude": 112.77834,
    "email": "store.rungkutmadya@familymartindonesia.com",
    "storePhone": "081110538206",
    "storeHead": "Amanatasya Utami Putri",
    "areaManager": "Alek Wihandoyo",
    "areaManagerEmail": "alek.wihandoyo@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2117",
    "name": "PAKUWON CITY",
    "type": "CVS",
    "city": "Surabaya",
    "address": "Ruko San Antonio N1 No. 91 Pakuwon City, Jl. Kalisari Utara 1 Kalisari, Kec. Mulyorejo, Surabaya 60112",
    "lat": -7.265231046716907,
    "lng": 112.80571638878628,
    "latitude": -7.265231046716907,
    "longitude": 112.80571638878628,
    "email": "store.pakuwoncity@familymartindonesia.com",
    "storePhone": "081110538207",
    "storeHead": "Tegar Irvansyah",
    "areaManager": "Yenfriza Indra Prabastian",
    "areaManagerEmail": "yenfriza.prabastian@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2118",
    "name": "BKR PELAJAR",
    "type": "CVS",
    "city": "Surabaya",
    "address": "Jl. BKR Pelajar No. 30, Kel. Ketabang, Kec. Genteng, Surabaya 60272",
    "lat": -7.31104,
    "lng": 112.6835,
    "latitude": -7.31104,
    "longitude": 112.6835,
    "email": "store.bkrpelajar@familymartindonesia.com",
    "storePhone": "081110529477",
    "storeHead": "Yuniar Indrayana",
    "areaManager": "Latifatul Reskia",
    "areaManagerEmail": "latifatul.reskia@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2119",
    "name": "WIYUNG SURABAYA",
    "type": "CVS",
    "city": "Surabaya",
    "address": "Jl. Raya Menganti Babatan No.A9 RT.001/003 Kel. Wiyung, Kec. Babatan, Surabaya 60227",
    "lat": -7.3139674,
    "lng": 112.6992445,
    "latitude": -7.3139674,
    "longitude": 112.6992445,
    "email": "store.wiyung@familymartindonesia.com",
    "storePhone": "081110529476",
    "storeHead": "Adrian Marfeyano Affanico",
    "areaManager": "Mochamad Maulana",
    "areaManagerEmail": "mochamad.maulana@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2120",
    "name": "SAWOJAJAR",
    "type": "CVS",
    "city": "Malang",
    "address": "Jl. Danau Toba G 7F 31, RT.009/RW.05 Kel. Sawojajar, Kec. Kedung Kandang, Malang",
    "lat": -7.97894,
    "lng": 112.65936,
    "latitude": -7.97894,
    "longitude": 112.65936,
    "email": "store.sawojajar@familymartindonesia.com",
    "storePhone": "081112531074",
    "storeHead": "Aditya Assa Reynaldy Wicaksana",
    "areaManager": "Yudhi Sasongko",
    "areaManagerEmail": "yudhi.sasongko@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2121",
    "name": "SOEKARNO HATTA",
    "type": "CVS",
    "city": "Malang",
    "address": "Jl. Soekarno-Hatta 9B Kelurahan Jatimulyo, Kecamatan Lowokwaru, Malang",
    "lat": -7.94538,
    "lng": 112.61844,
    "latitude": -7.94538,
    "longitude": 112.61844,
    "email": "store.soekarnohatta@familymartindonesia.com",
    "storePhone": "081112531075",
    "storeHead": "Pamela Dwi Mei Nanda",
    "areaManager": "Yudhi Sasongko",
    "areaManagerEmail": "yudhi.sasongko@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2122",
    "name": "KAWI MALANG",
    "type": "CVS",
    "city": "Malang",
    "address": "Jl. Terusan Kawi 9 RT 09/RW 05 Kel. Bareng, Kec. Klojen, Malang",
    "lat": -7.97382,
    "lng": 112.61585,
    "latitude": -7.97382,
    "longitude": 112.61585,
    "email": "store.kawimalang@familymartindonesia.com",
    "storePhone": "081112531073",
    "storeHead": "Ahmad Saroni",
    "areaManager": "Yudhi Sasongko",
    "areaManagerEmail": "yudhi.sasongko@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2123",
    "name": "GATE5 BANDARA JUANDA",
    "type": "Airport",
    "city": "Surabaya",
    "address": "GATE - 4 Jl. Ir. H. Juanda, Betro Kec. Sedati, Kabupaten Sidoarjo Jawa Timur",
    "lat": -7.375636,
    "lng": 112.797113,
    "latitude": -7.375636,
    "longitude": 112.797113,
    "email": "store.gate4bandarajuanda@familymartindonesia.com",
    "storePhone": "081190013617",
    "storeHead": "Verrel Arya Andino",
    "areaManager": "Alek Wihandoyo",
    "areaManagerEmail": "alek.wihandoyo@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2124",
    "name": "KAYU TANGAN",
    "type": "CVS",
    "city": "Malang",
    "address": "Jl. Jenderal Basuki Rahmat No.11A, Kel. Kauman, Kec. Klojen, Malang",
    "lat": -7.97993,
    "lng": 112.62993,
    "latitude": -7.97993,
    "longitude": 112.62993,
    "email": "store.kayutangan@familymartindonesia.com",
    "storePhone": "081112531076",
    "storeHead": "Muhammad Herwanto",
    "areaManager": "Yudhi Sasongko",
    "areaManagerEmail": "yudhi.sasongko@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2126",
    "name": "TLOGOMAS RAYA",
    "type": "CVS",
    "city": "Malang",
    "address": "Jl. Raya Tlogomas No.48A, Tlogomas, Lowokwaru Malang",
    "lat": -7.93041,
    "lng": 112.60293,
    "latitude": -7.93041,
    "longitude": 112.60293,
    "email": "store.tlogomasraya@familymartindonesia.com",
    "storePhone": "081190075424",
    "storeHead": "Safril Wahyu Setiadi",
    "areaManager": "Yudhi Sasongko",
    "areaManagerEmail": "yudhi.sasongko@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2127",
    "name": "IJEN",
    "type": "CVS",
    "city": "Malang",
    "address": "Jl. Besar Ijen No.89, Penanggungan, Klojen, Kota Malang, Jawa Timur",
    "lat": -7.96339,
    "lng": 112.62556,
    "latitude": -7.96339,
    "longitude": 112.62556,
    "email": "store.waruijen@familymartindonesia.com",
    "storePhone": "081181126765",
    "storeHead": "Agung Rizaldy",
    "areaManager": "Yudhi Sasongko",
    "areaManagerEmail": "yudhi.sasongko@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2128",
    "name": "SIGURA-GURA",
    "type": "CVS",
    "city": "Malang",
    "address": "Jl. Bend. Sigura-Gura Barat, Karangbesuki, Kec. Sukun, Kota Malang, Jawa Timur",
    "lat": -7.95755,
    "lng": 112.60643,
    "latitude": -7.95755,
    "longitude": 112.60643,
    "email": "store.siguragura@familymartindonesia.com",
    "storePhone": "081190075425",
    "storeHead": "Etak Dwi Pangestu",
    "areaManager": "Yudhi Sasongko",
    "areaManagerEmail": "yudhi.sasongko@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2129",
    "name": "PANGLIMA SUDIRMAN BATU",
    "type": "CVS",
    "city": "Malang",
    "address": "Jl. Panglima Sudirman No.58 RT.006 RW.07 Ngaglik, Kec. Batu, Kota Batu Jawa Timur",
    "lat": -7.86948,
    "lng": 112.52188,
    "latitude": -7.86948,
    "longitude": 112.52188,
    "email": "store.panglimasudirman@familymartindonesia.com",
    "storePhone": "081190087476",
    "storeHead": "Rio Putra Pramudia",
    "areaManager": "Yudhi Sasongko",
    "areaManagerEmail": "yudhi.sasongko@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2130",
    "name": "GAJAH MADA RAYA",
    "type": "CVS",
    "city": "Sidoarjo",
    "address": "Jl. Raya Gajah Mada No.11-13, Kel. Sidokumpul Kec. Sidoarjo, Kab. Sidoarjo",
    "lat": -7.451875867,
    "lng": 112.7178547,
    "latitude": -7.451875867,
    "longitude": 112.7178547,
    "email": "store.gajahmadaraya@familymartindonesia.com",
    "storePhone": "081181140276",
    "storeHead": "Erico Ferdiansyah",
    "areaManager": "Alek Wihandoyo",
    "areaManagerEmail": "alek.wihandoyo@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2131",
    "name": "LARANGAN RAYA",
    "type": "CVS",
    "city": "Sidoarjo",
    "address": "Jl. Raya Larangan No.35, Dusun Larangan Larangan, Kec. Candi, Kabupaten Sidoarjo Jawa Timur",
    "lat": -7.47092,
    "lng": 112.71617,
    "latitude": -7.47092,
    "longitude": 112.71617,
    "email": "store.laranganraya@familymartindonesia.com",
    "storePhone": "081190009073",
    "storeHead": "Mochammad Ikbal Raharjo",
    "areaManager": "Alek Wihandoyo",
    "areaManagerEmail": "alek.wihandoyo@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2132",
    "name": "PAGERWOJO",
    "type": "CVS",
    "city": "Sidoarjo",
    "address": "Jl. Pagerwojo No.2A-B, Nggrekmas Pagerwojo, Kec. Buduran, Kabupaten Sidoarjo Jawa Timur",
    "lat": -7.440823069,
    "lng": 112.7120453,
    "latitude": -7.440823069,
    "longitude": 112.7120453,
    "email": "store.pagerwojo@familymartindonesia.com",
    "storePhone": "081190091130",
    "storeHead": "Muhammad Raihan Oetavian",
    "areaManager": "Alek Wihandoyo",
    "areaManagerEmail": "alek.wihandoyo@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2133",
    "name": "GRESIK MANYAR",
    "type": "CVS",
    "city": "Gresik",
    "address": "PT Harum Alam Segar, Jl. Raya Sukomulyo KM.24, Manyar, Gresik",
    "lat": -7.1313095,
    "lng": 112.61292,
    "latitude": -7.1313095,
    "longitude": 112.61292,
    "email": "store.gresik@familymartindonesia.com",
    "storePhone": "081190073686",
    "storeHead": "Moh. Kholil",
    "areaManager": "Mochamad Maulana",
    "areaManagerEmail": "mochamad.maulana@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2134",
    "name": "BEBEKAN RAYA",
    "type": "CVS",
    "city": "Sidoarjo",
    "address": "Jl. Raya Bebekan No.9, Bebekan, Kec. Taman, Kabupaten Sidoarjo, Jawa Timur",
    "lat": -7.34552,
    "lng": 112.69861,
    "latitude": -7.34552,
    "longitude": 112.69861,
    "email": "store.bebekanraya@familymartindonesia.com",
    "storePhone": "081119727632",
    "storeHead": "Insanul Azizi",
    "areaManager": "Alek Wihandoyo",
    "areaManagerEmail": "alek.wihandoyo@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2135",
    "name": "PANGLIMA SUDIRMAN GRESIK",
    "type": "CVS",
    "city": "Gresik",
    "address": "Jl. Panglima Sudirman No.121 Kramatandap, Gapurosukolilo, Kec. Gresik, Jawa Timur",
    "lat": -7.168343306,
    "lng": 112.6544481,
    "latitude": -7.168343306,
    "longitude": 112.6544481,
    "email": "store.panglimagresik@familymartindonesia.com",
    "storePhone": "81181117153",
    "storeHead": "Habib Syifatun Ihsan",
    "areaManager": "Mochamad Maulana",
    "areaManagerEmail": "mochamad.maulana@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2136",
    "name": "INDRAGIRI DARMO",
    "type": "CVS",
    "city": "Surabaya",
    "address": "Jl. Indragiri No.9, Darmo, Wonokromo Surabaya Jawa Timur",
    "lat": -7.28791,
    "lng": 112.73171,
    "latitude": -7.28791,
    "longitude": 112.73171,
    "email": "store.indragiridarmo@familymartindonesia.com",
    "storePhone": "081181119665",
    "storeHead": "Dian Aprillia Lestari",
    "areaManager": "Latifatul Reskia",
    "areaManagerEmail": "latifatul.reskia@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2137",
    "name": "GKB GRESIK",
    "type": "CVS",
    "city": "Gresik",
    "address": "Jl. Jawa No.112, Karanggondang, Yosowilangun Kec. Manyar, Kabupaten Gresik Jawa Timur",
    "lat": -7.14862,
    "lng": 112.61408,
    "latitude": -7.14862,
    "longitude": 112.61408,
    "email": "store.gkbgresik@familymartindonesia.com",
    "storePhone": "081181117154",
    "storeHead": "Ega Pangesti Ayu Tyaswening",
    "areaManager": "Mochamad Maulana",
    "areaManagerEmail": "mochamad.maulana@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2138",
    "name": "SUPRIYADI MALANG",
    "type": "CVS",
    "city": "Malang",
    "address": "Jl. S Supriyadi No.12 RT 006 RW 004, Bandungrejosari, Malang, Jawa Timur, 65148",
    "lat": -8.00471514,
    "lng": 112.6179708,
    "latitude": -8.00471514,
    "longitude": 112.6179708,
    "email": "store.supriyadimalang@familymartindonesia.com",
    "storePhone": "081119724450",
    "storeHead": "Marizka Aurelly Rahmadina",
    "areaManager": "Yudhi Sasongko",
    "areaManagerEmail": "yudhi.sasongko@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2139",
    "name": "KEMANTREN RAYA SIDOARJO",
    "type": "CVS",
    "city": "Sidoarjo",
    "address": "Jl. Raya Kemantren No.343, Brajan Kec. Buduran, Kabupaten Sidoarjo Jawa Timur",
    "lat": -7.410319321,
    "lng": 112.7260041,
    "latitude": -7.410319321,
    "longitude": 112.7260041,
    "email": "store.kemantrenrayasidoarjo@familymartindonesia.com",
    "storePhone": "081119727631",
    "storeHead": "M. Satria Nur Ulfa Putra",
    "areaManager": "Alek Wihandoyo",
    "areaManagerEmail": "alek.wihandoyo@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2140",
    "name": "CITRALAND DRIVE THRU",
    "type": "CVS",
    "city": "Surabaya",
    "address": "Kawasan bukit telaga golf Blok TA 4 No.15 Jeruk Lakarsantri, Surabaya Jawa Timur",
    "lat": -7.294791538,
    "lng": 112.6487223,
    "latitude": -7.294791538,
    "longitude": 112.6487223,
    "email": "store.citralanddrivethru@familymartindonesia.com",
    "storePhone": "081181143148",
    "storeHead": "Rahmad Suryadi",
    "areaManager": "Latifatul Reskia",
    "areaManagerEmail": "latifatul.reskia@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2141",
    "name": "UNAIR KAMPUS C",
    "type": "CVS",
    "city": "Surabaya",
    "address": "UNAIR KAMPUS C : Gedung ACC,  Kampus C Mulyorejo, Jl. Dr. Ir. H. Soekarno, Surabaya 60115",
    "lat": -7.264786447,
    "lng": 112.7836693,
    "latitude": -7.264786447,
    "longitude": 112.7836693,
    "email": "store.unairkampusc@familymartindonesia.com",
    "storePhone": "081119712943",
    "storeHead": "Hanif Rizkiansyah Nur Ashar Pribadi",
    "areaManager": "Yenfriza Indra Prabastian",
    "areaManagerEmail": "yenfriza.prabastian@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2142",
    "name": "MANUKAN TAMA",
    "type": "CVS",
    "city": "Surabaya",
    "address": "Jl. Manukan Tama No.172, Manukan Kulon, Kec. Tandes, Surabaya - Jawa Timur",
    "lat": -7.266687847,
    "lng": 112.6663483,
    "latitude": -7.266687847,
    "longitude": 112.6663483,
    "email": "store.manukantama@familymartindonesia.com",
    "storePhone": "081181410184",
    "storeHead": "Fitri Adinda Rahmadany",
    "areaManager": "Latifatul Reskia",
    "areaManagerEmail": "latifatul.reskia@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2143",
    "name": "SULFAT RAYA",
    "type": "CVS",
    "city": "Malang",
    "address": "Ruko Raya Sulfat No.Kav 1-2, Purwantoro Kec. Blimbing, Malang Jawa Timur",
    "lat": -7.960782465,
    "lng": 112.6506224,
    "latitude": -7.960782465,
    "longitude": 112.6506224,
    "email": "store.sulfat@familymartindonesia.com",
    "storePhone": "081119734579",
    "storeHead": "Tiara Ajeng Dea Fitriani",
    "areaManager": "Yudhi Sasongko",
    "areaManagerEmail": "yudhi.sasongko@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2144",
    "name": "BARATA JAYA",
    "type": "CVS",
    "city": "Surabaya",
    "address": "Jl. Barata Jaya No.23, Baratajaya Kec. Gubeng, Surabaya Jawa Timur",
    "lat": -7.298598305,
    "lng": 112.7575081,
    "latitude": -7.298598305,
    "longitude": 112.7575081,
    "email": "store.baratajaya@familymartindonesia.com",
    "storePhone": "081181410157",
    "storeHead": "Intan Afifah Agustina Baiku",
    "areaManager": "Mochamad Maulana",
    "areaManagerEmail": "mochamad.maulana@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2145",
    "name": "PONDOK JATI",
    "type": "CVS",
    "city": "Sidoarjo",
    "address": "Jl. Pondok Jati Blok C No.7,  Jati, Kec. Sidoarjo, Sidoarjo - Jawa Timur",
    "lat": -7.446599318,
    "lng": 112.702134,
    "latitude": -7.446599318,
    "longitude": 112.702134,
    "email": "store.pondokjati@familymartindonesia.com",
    "storePhone": "0811197455946",
    "storeHead": "Eqqi Bagas Fernando",
    "areaManager": "Alek Wihandoyo",
    "areaManagerEmail": "alek.wihandoyo@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2146",
    "name": "TERUSAN DIENG",
    "type": "CVS",
    "city": "Malang",
    "address": "Jl. Terusan Dieng Raya No. 51, Pisangcandi, Kec. Sukun, Malang-Jawa Timur",
    "lat": -7.973092894,
    "lng": 112.609711,
    "latitude": -7.973092894,
    "longitude": 112.609711,
    "email": "store.dieng@familymartindonesia.com",
    "storePhone": "081119745947",
    "storeHead": "Alika Intan Mustika",
    "areaManager": "Yudhi Sasongko",
    "areaManagerEmail": "yudhi.sasongko@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2148",
    "name": "SIDOSERMO WONOCOLO",
    "type": "CVS",
    "city": "Surabaya",
    "address": "Jl. Sidosermo Airdas Blok A No. 1,  Kec. Wonocolo Surabaya - Jawa Timur",
    "lat": -7.314916887,
    "lng": 112.749497,
    "latitude": -7.314916887,
    "longitude": 112.749497,
    "email": "store.sidosermowonocolo@familymartindonesia.com",
    "storePhone": "081119760067",
    "storeHead": "Anas Candra Saputra",
    "areaManager": "Mochamad Maulana",
    "areaManagerEmail": "mochamad.maulana@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2150",
    "name": "SOEKARNO HATTA 2",
    "type": "CVS",
    "city": "Malang",
    "address": "Jl. Soekarno Hatta No.36 RT 002 RW 014, Kel. Mojolangu, Kec. Lowokwaru, Kota Malang, Jawa Timur",
    "lat": -7.938645273,
    "lng": 112.629584,
    "latitude": -7.938645273,
    "longitude": 112.629584,
    "email": "store.soekarnohatta2@familymartindonesia.com",
    "storePhone": "081181410190",
    "storeHead": "Achmad Zakaria Bessar",
    "areaManager": "Yudhi Sasongko",
    "areaManagerEmail": "yudhi.sasongko@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2152",
    "name": "EDUCITY APARTEMEN",
    "type": "Housing",
    "city": "Surabaya",
    "address": "Apartment Educity Surabaya Unit : Yale 00-01 Kalisari, Mulyorejo, Surabaya - Jawa Timur",
    "lat": -7.272294250503265,
    "lng": 112.80824942859554,
    "latitude": -7.272294250503265,
    "longitude": 112.80824942859554,
    "email": "store.educityapartemen@familymartindonesia.com",
    "storePhone": "081181410182",
    "storeHead": "Achmad Yuda Saputra",
    "areaManager": "Yenfriza Indra Prabastian",
    "areaManagerEmail": "yenfriza.prabastian@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2153",
    "name": "SEDATI GEDE",
    "type": "CVS",
    "city": "Sidoarjo",
    "address": "Jl. Raya Sedati Gede No.122, Gebang, Sedati Gede, Kec. Sedati, Kab. Sidoarjo, Jawa Timur",
    "lat": -7.377496369,
    "lng": 112.7626774,
    "latitude": -7.377496369,
    "longitude": 112.7626774,
    "email": "store.sedatigede@familymartindonesia.com",
    "storePhone": "081181410161",
    "storeHead": "Khofifatul Mukarromah",
    "areaManager": "Alek Wihandoyo",
    "areaManagerEmail": "alek.wihandoyo@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2154",
    "name": "REST AREA KM 754 A",
    "type": "CVS",
    "city": "Sidoarjo",
    "address": "Jalan Tol Surabaya - Gempol No.KM. 754,  Ngepung, Sidokepung Buduran, Sidoarjo 61252 - Jawa Timur",
    "lat": -7.42672,
    "lng": 112.694378,
    "latitude": -7.42672,
    "longitude": 112.694378,
    "email": "store.restareakm754a@familymartindonesia.com",
    "storePhone": "081119722521",
    "storeHead": "Elis Dwi Islamia",
    "areaManager": "Alek Wihandoyo",
    "areaManagerEmail": "alek.wihandoyo@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2155",
    "name": "UNESA KETINTANG",
    "type": "CVS",
    "city": "Surabaya",
    "address": "Jl. Ketintang No 70 Kec. Ketintang, Gayungan Surabaya",
    "lat": -7.311244589,
    "lng": 112.7295595,
    "latitude": -7.311244589,
    "longitude": 112.7295595,
    "email": "store.unesaketintang@familymartindonesia.com",
    "storePhone": "081181459224",
    "storeHead": "Ema Feta Rini",
    "areaManager": "Mochamad Maulana",
    "areaManagerEmail": "mochamad.maulana@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2156",
    "name": "PONDOK CANDRA",
    "type": "CVS",
    "city": "Sidoarjo",
    "address": "Jl. Raya Taman Asri D44-D45, RT 016/RW 006 Tambaksumur, Kec. Waru Sidoarjo - Jawa Timur",
    "lat": -7.344904457,
    "lng": 112.7784497,
    "latitude": -7.344904457,
    "longitude": 112.7784497,
    "email": "store.pondokcandra@familymartindonesia.com",
    "storePhone": "081111307203",
    "storeHead": "Camelia Azarah",
    "areaManager": "Alek Wihandoyo",
    "areaManagerEmail": "alek.wihandoyo@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "2157",
    "name": "PANDUGO",
    "type": "CVS",
    "city": "Surabaya",
    "address": "Jl. Raya Pandugo No.64-70, Penjaringan Sari Kec. Rungkut, Surabaya Jawa Timur",
    "lat": -7.321560721,
    "lng": 112.78693,
    "latitude": -7.321560721,
    "longitude": 112.78693,
    "email": "store.pandugo@familymartindonesia.com",
    "storePhone": "081111333056",
    "storeHead": "Wijiyanto Tri Utama",
    "areaManager": "Alek Wihandoyo",
    "areaManagerEmail": "alek.wihandoyo@familymartindonesia.com",
    "regionalManager": "Yudhistira Arya Duvall",
    "regionalManagerEmail": "yudhistira.arya@familymartindonesia.com"
  },
  {
    "code": "3001",
    "name": "BDG SUKAJADI",
    "type": "CVS",
    "city": "Bandung",
    "address": "Jl. Sukajadi Cipedes No.142 RT 01 RW 06,Pasteur Kec. Sukajadi, Bandung",
    "lat": -6.889333721,
    "lng": 107.5970026,
    "latitude": -6.889333721,
    "longitude": 107.5970026,
    "email": "store.bdgsukajadi@familymartindonesia.com",
    "storePhone": "081181446793",
    "storeHead": "Vincensia Sachiko Citramaria Puspita",
    "areaManager": "Hadi Ilman",
    "areaManagerEmail": "hadi.ilman@familymartindonesia.com",
    "regionalManager": "Novy Rusnani",
    "regionalManagerEmail": "novy.rusnani@familymartindonesia.com"
  },
  {
    "code": "3002",
    "name": "BDG SURYA SUMANTRI",
    "type": "CVS",
    "city": "Bandung",
    "address": "Jl. Prof. drg. Soeria Soemantri No.57, ukawarna, Kec. Sukajadi, Bandung, Jawa Barat, 40164",
    "lat": -6.885183082,
    "lng": 107.5811895,
    "latitude": -6.885183082,
    "longitude": 107.5811895,
    "email": "store.bdgsuryasumantri@familymartindonesia.com",
    "storePhone": "081181446788",
    "storeHead": "Yoga Bastian Wiranto",
    "areaManager": "Hadi Ilman",
    "areaManagerEmail": "hadi.ilman@familymartindonesia.com",
    "regionalManager": "Novy Rusnani",
    "regionalManagerEmail": "novy.rusnani@familymartindonesia.com"
  },
  {
    "code": "3003",
    "name": "BDG CIHAMPELAS",
    "type": "CVS",
    "city": "Bandung",
    "address": "Jl. Cihampelas No 186 Kav 2-3, Cipaganti, Kec. Coblong, Bandung, Jawa Barat, 40131",
    "lat": -6.892849064,
    "lng": 107.6043097,
    "latitude": -6.892849064,
    "longitude": 107.6043097,
    "email": "store.bdgcihampelas@familymartindonesia.com",
    "storePhone": "081181446791",
    "storeHead": "Muhammad Nur Rizqi Ramadhan",
    "areaManager": "Hadi Ilman",
    "areaManagerEmail": "hadi.ilman@familymartindonesia.com",
    "regionalManager": "Novy Rusnani",
    "regionalManagerEmail": "novy.rusnani@familymartindonesia.com"
  },
  {
    "code": "3004",
    "name": "BDG BRAGA",
    "type": "CVS",
    "city": "Bandung",
    "address": "Jl. Braga No.44, Braga, Kec. Sumur Bandung",
    "lat": -6.917994632,
    "lng": 107.609547,
    "latitude": -6.917994632,
    "longitude": 107.609547,
    "email": "store.bdgbraga@familymartindonesia.com",
    "storePhone": "081181454590",
    "storeHead": "Muhammad Aji Santoso",
    "areaManager": "Hadi Ilman",
    "areaManagerEmail": "hadi.ilman@familymartindonesia.com",
    "regionalManager": "Novy Rusnani",
    "regionalManagerEmail": "novy.rusnani@familymartindonesia.com"
  },
  {
    "code": "3005",
    "name": "BDG 23 PASKAL",
    "type": "CVS",
    "city": "Bandung",
    "address": "Jl. Pasir Kaliki No.25-27 Ruko Paskal 23 blok F46-47, Bandung",
    "lat": -6.914572442,
    "lng": 107.5934491,
    "latitude": -6.914572442,
    "longitude": 107.5934491,
    "email": "store.bdg23paskal@familymartindonesia.com",
    "storePhone": "081181446799",
    "storeHead": "Rahmat Hidayat",
    "areaManager": "Hadi Ilman",
    "areaManagerEmail": "hadi.ilman@familymartindonesia.com",
    "regionalManager": "Novy Rusnani",
    "regionalManagerEmail": "novy.rusnani@familymartindonesia.com"
  },
  {
    "code": "3006",
    "name": "BDG R.E MARTADINATA",
    "type": "CVS",
    "city": "Bandung",
    "address": "RE Martadinata St No.70, Citarum Bandung Wetan, Bandung",
    "lat": -6.906014475,
    "lng": 107.620853,
    "latitude": -6.906014475,
    "longitude": 107.620853,
    "email": "store.bdgremartadinata@familymartindonesia.com",
    "storePhone": "081181459226",
    "storeHead": "Naufal Azmi Zainaludin",
    "areaManager": "Novy Rusnani",
    "areaManagerEmail": "novy.rusnani@familymartindonesia.com",
    "regionalManager": "Novy Rusnani",
    "regionalManagerEmail": "novy.rusnani@familymartindonesia.com"
  },
  {
    "code": "3007",
    "name": "BDG GATSU",
    "type": "CVS",
    "city": "Bandung",
    "address": "Jl. Gatot Subroto No.164, RT 001/RW 009, Kec. Lengkong, Bandung, Jawa Barat, 40263",
    "lat": -6.928078289,
    "lng": 107.6363947,
    "latitude": -6.928078289,
    "longitude": 107.6363947,
    "email": "store.bdggatsu@familymartindonesia.com",
    "storePhone": "081181459228",
    "storeHead": "Iin Silviani",
    "areaManager": "Novy Rusnani",
    "areaManagerEmail": "novy.rusnani@familymartindonesia.com",
    "regionalManager": "Novy Rusnani",
    "regionalManagerEmail": "novy.rusnani@familymartindonesia.com"
  },
  {
    "code": "3008",
    "name": "BDG DAGO",
    "type": "CVS",
    "city": "Bandung",
    "address": "Jl. Dago No.99, Lebak Siliwangi, Kec. Coblong, Bandung, Jawa Barat, 40132",
    "lat": -6.894506091,
    "lng": 107.6127096,
    "latitude": -6.894506091,
    "longitude": 107.6127096,
    "email": "store.bdgdago@familymartindonesia.com",
    "storePhone": "081181459230",
    "storeHead": "Melda Debbi Sari",
    "areaManager": "Hadi Ilman",
    "areaManagerEmail": "hadi.ilman@familymartindonesia.com",
    "regionalManager": "Novy Rusnani",
    "regionalManagerEmail": "novy.rusnani@familymartindonesia.com"
  },
  {
    "code": "3009",
    "name": "BDG MEKARWANGI",
    "type": "CVS",
    "city": "Bandung",
    "address": "Jl. Mekar Utama I No. 1J - 1K, Mekarwangi Kec. Bojongloa Kidul, Bandung Jawa Barat",
    "lat": -6.954857279,
    "lng": 107.6100631,
    "latitude": -6.954857279,
    "longitude": 107.6100631,
    "email": "store.bdgmekarwangi@familymartindonesia.com",
    "storePhone": "081181482852",
    "storeHead": "Rofy Naufal Fauzan",
    "areaManager": "Novy Rusnani",
    "areaManagerEmail": "novy.rusnani@familymartindonesia.com",
    "regionalManager": "Novy Rusnani",
    "regionalManagerEmail": "novy.rusnani@familymartindonesia.com"
  },
  {
    "code": "3010",
    "name": "BDG PASKAL",
    "type": "CVS",
    "city": "Bandung",
    "address": "Jl. Pasir kaliki No.68 RT 01 RW 09,Pasir kaliki Kec. Cicendo, Bandung Jawa Barat",
    "lat": -6.910613221,
    "lng": 107.5980188,
    "latitude": -6.910613221,
    "longitude": 107.5980188,
    "email": "store.bdgpaskal@familymartindonesia.com",
    "storePhone": "081114561063",
    "storeHead": "Mirdat",
    "areaManager": "Hadi Ilman",
    "areaManagerEmail": "hadi.ilman@familymartindonesia.com",
    "regionalManager": "Novy Rusnani",
    "regionalManagerEmail": "novy.rusnani@familymartindonesia.com"
  },
  {
    "code": "3013",
    "name": "BDG SUKAMISKIN ARCAMANIK",
    "type": "CVS",
    "city": "Bandung",
    "address": "Jl. Raya Sukamiskin RT 001 RW 004,  Sukamiskin, Kec. Arcamanik,  Bandung - Jawa Barat",
    "lat": -6.904749682,
    "lng": 107.6769561,
    "latitude": -6.904749682,
    "longitude": 107.6769561,
    "email": "store.bdgsukamiskin@familymartindonesia.com",
    "storePhone": "081114405175",
    "storeHead": "Sutris Ismawan",
    "areaManager": "Novy Rusnani",
    "areaManagerEmail": "novy.rusnani@familymartindonesia.com",
    "regionalManager": "Novy Rusnani",
    "regionalManagerEmail": "novy.rusnani@familymartindonesia.com"
  },
  {
    "code": "3014",
    "name": "BDG PURNAWARMAN",
    "type": "CVS",
    "city": "Bandung",
    "address": "Jl. Purnawarman No.2,RT 02/RW 05,Babakan Ciamis Kec. Sumur Bandung,Bandung Jawa Barat",
    "lat": -6.909273223449122,
    "lng": 107.60876464316003,
    "latitude": -6.909273223449122,
    "longitude": 107.60876464316003,
    "email": "store.bdgpurnawarman@familymartindonesia.com",
    "storePhone": "081114627703",
    "storeHead": "",
    "areaManager": "Novy Rusnani",
    "areaManagerEmail": "novy.rusnani@familymartindonesia.com",
    "regionalManager": "Novy Rusnani",
    "regionalManagerEmail": "novy.rusnani@familymartindonesia.com"
  },
  {
    "code": "3015",
    "name": "BDG CIWASTRA",
    "type": "CVS",
    "city": "Bandung",
    "address": "Jl. Ciwastra No.165, Mekarjaya, Kec. Rancasari, Bandung - Jawa Barat",
    "lat": -6.959004757,
    "lng": 107.6594223,
    "latitude": -6.959004757,
    "longitude": 107.6594223,
    "email": "store.bdgciwastra@familymartindonesia.com",
    "storePhone": "081111309309",
    "storeHead": "Aldi Setiawan",
    "areaManager": "Novy Rusnani",
    "areaManagerEmail": "novy.rusnani@familymartindonesia.com",
    "regionalManager": "Novy Rusnani",
    "regionalManagerEmail": "novy.rusnani@familymartindonesia.com"
  },
  {
    "code": "3016",
    "name": "BDG BUAH BATU",
    "type": "CVS",
    "city": "Bandung",
    "address": "Jl. Buah Batu No.247, RT 005/RW 004, Turangga, Kec. Lengkong,  Bandung - Jawa Barat",
    "lat": -6.945156195,
    "lng": 107.6308433,
    "latitude": -6.945156195,
    "longitude": 107.6308433,
    "email": "store.bdgbuahbatu@familymartindonesia.com",
    "storePhone": "081111307714",
    "storeHead": "Encep Mamun Nawawi",
    "areaManager": "Novy Rusnani",
    "areaManagerEmail": "novy.rusnani@familymartindonesia.com",
    "regionalManager": "Novy Rusnani",
    "regionalManagerEmail": "novy.rusnani@familymartindonesia.com"
  },
  {
    "code": "3017",
    "name": "BDG TERUSAN JAKARTA",
    "type": "CVS",
    "city": "Bandung",
    "address": "Jl. Terusan Jakarta No.87, RT01/RW02 Antapani Kulon, Kec. Antapani, Bandung - Jawa Barat",
    "lat": -6.912430429,
    "lng": 107.6523451,
    "latitude": -6.912430429,
    "longitude": 107.6523451,
    "email": "store.bdgterusanjkt@familymartindonesia.com",
    "storePhone": "TBC",
    "storeHead": "Hilmi Munawar",
    "areaManager": "Novy Rusnani",
    "areaManagerEmail": "novy.rusnani@familymartindonesia.com",
    "regionalManager": "Novy Rusnani",
    "regionalManagerEmail": "novy.rusnani@familymartindonesia.com"
  },
  {
    "code": "3018",
    "name": "BDG SINDANG SIRNA",
    "type": "CVS",
    "city": "Bandung",
    "address": "Jl. Sindang Sirna No.37, RT/RW 006/007, Gegerkalong, Kec. Sukasari, Bandung, Jawa Barat",
    "lat": -6.8778768375263715,
    "lng": 107.59074636101343,
    "latitude": -6.8778768375263715,
    "longitude": 107.59074636101343,
    "email": "store.bdgsindangsirna@familymartindonesia.com",
    "storePhone": "081114620385",
    "storeHead": "",
    "areaManager": "Hadi Ilman",
    "areaManagerEmail": "hadi.ilman@familymartindonesia.com",
    "regionalManager": "Novy Rusnani",
    "regionalManagerEmail": "novy.rusnani@familymartindonesia.com"
  },
  {
    "code": "3019",
    "name": "BDG PASTEUR",
    "type": "CVS",
    "city": "Bandung",
    "address": "Jl. DR. Djunjunan No.123, RT/RW 002/003, Pajajaran Kec. Cicendo, Bandung Jawa Barat",
    "lat": -6.8947397865289615,
    "lng": 107.58771859563687,
    "latitude": -6.8947397865289615,
    "longitude": 107.58771859563687,
    "email": "store.bdgpasteur@familymartindonesia.com",
    "storePhone": "081114627694",
    "storeHead": "Muhammad Rafi Ramadhan",
    "areaManager": "Hadi Ilman",
    "areaManagerEmail": "hadi.ilman@familymartindonesia.com",
    "regionalManager": "Novy Rusnani",
    "regionalManagerEmail": "novy.rusnani@familymartindonesia.com"
  },
  {
    "code": "3021",
    "name": "BDG BATUNUNGGAL INDAH",
    "type": "CVS",
    "city": "Bandung",
    "address": "Jl. Batununggal Indah I, RT 007/RW 001 Batununggal, Kec. Bandung Kidul, Bandung - Jawa Barat",
    "lat": -6.952077339500237,
    "lng": 107.6269687827805,
    "latitude": -6.952077339500237,
    "longitude": 107.6269687827805,
    "email": "store.bdgbatununggal@familymartindonesia.com",
    "storePhone": "081111333058",
    "storeHead": "Baginda Ariabadi",
    "areaManager": "Hadi Ilman",
    "areaManagerEmail": "hadi.ilman@familymartindonesia.com",
    "regionalManager": "Novy Rusnani",
    "regionalManagerEmail": "novy.rusnani@familymartindonesia.com"
  }
];

export const INITIAL_BESTIE_OWNERSHIP: BestieStoreOwnership[] = [
  {
    "bestieName": "Aan Bagus Permana",
    "storeCode": "0086",
    "storeName": "INDONESIA CHEMICON JABABEKA",
    "originalStoreName": "INDONESIA CHEMICON JABABEKA",
    "address": "Kawasan Ejip-East Jakarta Industrial Park,Plot 4C,Cikarang Selatan,Bekasi,Jawa Barat 17550",
    "areaManager": "Rani Citra Dewi",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Aan Bagus Permana",
    "storeCode": "0480",
    "storeName": "DAIKIN INDUSTRIES INDONESIA",
    "originalStoreName": "DAIKIN INDUSTRIES INDONESIA",
    "address": "PT. Daikin Industries Indonesia, Pasirranji, Cikarang Tengah, Bekasi, Jawa Barat, 17530",
    "areaManager": "Rani Citra Dewi",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Aan Bagus Permana",
    "storeCode": "0540",
    "storeName": "REST AREA KM 39 A",
    "originalStoreName": "REST AREA KM 39 A",
    "address": "Tol Jakarta-Cikampek Km No.39 A, Pasirtanjung, Kec. Cikarang Pusat, Kabupaten Bekasi - Jawa Barat",
    "areaManager": "Rani Citra Dewi",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Aan Bagus Permana",
    "storeCode": "0555",
    "storeName": "RE MARTADINATA",
    "originalStoreName": "RE MARTADINATA",
    "address": "Jl. RE. Martadinata No.19-20, Karangbaru, Kec. Cikarang Utara, Bekasi, Jawa Barat, 17530",
    "areaManager": "Rani Citra Dewi",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Aan Bagus Permana",
    "storeCode": "0442",
    "storeName": "AHM PLANT 6 DELTAMAS",
    "originalStoreName": "AHM PLANT 6 DELTAMAS",
    "address": "Kawasan Industri GIIC,Jl. Dandelion Blok DF No.1 Sukamukti, Kec. Bojongmangu, Kabupaten Bekasi",
    "areaManager": "Rani Citra Dewi",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Aan Bagus Permana",
    "storeCode": "0031",
    "storeName": "TOYOTA PLANT 3 KARAWANG",
    "originalStoreName": "TOYOTA PLANT 3 KARAWANG",
    "address": "Pt.Toyota Motor Manufacturing Indonesia (Tmmin) Plant 3 Jln.Transheksa Kiit Lot Kjie Toyota Desa Magakarya,Teluk Jambe Barat, Karawang Barat-Jawa Bara. Kode Pos 41361",
    "areaManager": "Nuryaman",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Aan Bagus Permana",
    "storeCode": "0097",
    "storeName": "ADM CASTING PLANT 3 KARAWANG",
    "originalStoreName": "ADM CASTING PLANT 3 KARAWANG",
    "address": "Jl. Maligi Raya Lot.A5, Karawang Industri KIIC, Jl. Tol Jakarta Cikampek KM47, Karawang Barat 41361, Jawa Barat",
    "areaManager": "Rahmat Widodo",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Aan Bagus Permana",
    "storeCode": "0099",
    "storeName": "ADM ENGINE PLANT 2 KARAWANG",
    "originalStoreName": "ADM ENGINE PLANT 2 KARAWANG",
    "address": "Jl. Maligi VI-M16, Kawasan Industri KIIC, Jl. Tol Jakarta, Cikampek KM47, Karawang Barat 41361, Jawa Barat",
    "areaManager": "Rahmat Widodo",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Aan Bagus Permana",
    "storeCode": "0032",
    "storeName": "ATI KARAWANG",
    "originalStoreName": "ATI KARAWANG",
    "address": "Gedung Pt At Indonesia. Jl. Maligi Iii H1-5. 41361",
    "areaManager": "Nuryaman",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Aan Bagus Permana",
    "storeCode": "0034",
    "storeName": "TOYOTA PLANT 1 KARAWANG",
    "originalStoreName": "TOYOTA PLANT 1 KARAWANG",
    "address": "Kawasan Industri Kiic Tol Jakarta Cikampek Km 47.Jl.Permata Raya Lot Dd-1, Karawang-Jawa Barat",
    "areaManager": "Nuryaman",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Aan Bagus Permana",
    "storeCode": "0349",
    "storeName": "PAHLAWAN REVOLUSI",
    "originalStoreName": "PAHLAWAN REVOLUSI",
    "address": "Jl. Pahlawan Revolusi No. 67, Kelurahan Pondok Bambu, Kecamatan Duren Sawit, Jakarta Timur",
    "areaManager": "M Rizki Dharma Subagja",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Aan Bagus Permana",
    "storeCode": "0436",
    "storeName": "KALIMALANG RAYA",
    "originalStoreName": "KALIMALANG RAYA",
    "address": "Jl. Raya Kalimalang No.12g, RT.2/RW.16, Duren Sawit, Jakarta Timur",
    "areaManager": "M Rizki Dharma Subagja",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Aan Bagus Permana",
    "storeCode": "0212",
    "storeName": "CIPINANG INDAH RAYA",
    "originalStoreName": "CIPINANG INDAH RAYA",
    "address": "Jl. Cipinang Indah Raya II, Kel. Pondok Bambu Kec. Duren Sawit,Jakarta Timur",
    "areaManager": "Reza Fitriadi",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Aan Bagus Permana",
    "storeCode": "0419",
    "storeName": "PAHLAWAN REVOLUSI 2",
    "originalStoreName": "PAHLAWAN REVOLUSI 2",
    "address": "Jl. Pahlawan Revolusi No.18, RT.4/RW.1, Klender Duren Sawit, Jakarta Timur",
    "areaManager": "M Rizki Dharma Subagja",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Aan Bagus Permana",
    "storeCode": "0360",
    "storeName": "RADIN INTEN",
    "originalStoreName": "RADIN INTEN",
    "address": "Jl. Radin Inten II No. 7 RT.008/RW.010 Kel. Duren Sawit, Jakarta Timur",
    "areaManager": "Rheza Fakhrian Sampurno",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Aan Bagus Permana",
    "storeCode": "0399",
    "storeName": "BASUKI RAHMAT",
    "originalStoreName": "BASUKI RAHMAT",
    "address": "Jl. Jend. Basuki Rachmat Kel, RT.1/RW.6 Pd. bambu Duren Sawit Jakarta timur",
    "areaManager": "Muhamad Angkih Maulana",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Aan Bagus Permana",
    "storeCode": "0428",
    "storeName": "SPBU PERTAMINA BASUKI RACHMAT",
    "originalStoreName": "SPBU PERTAMINA BASUKI RACHMAT",
    "address": "Jl. Jend. Basuki Rachmat No.64,RT.11/RW.10, Cipinang Besar Sel., Kecamatan Jatinegara, Jakarta Timur",
    "areaManager": "Muhamad Angkih Maulana",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Aan Bagus Permana",
    "storeCode": "0460",
    "storeName": "CIPINANG JAYA RAYA",
    "originalStoreName": "CIPINANG JAYA RAYA",
    "address": "Jl. Cipinang Jaya Raya Blok F No.70 Cipinang Besar Sel, Kec Jatinegara Jakarta",
    "areaManager": "Muhamad Angkih Maulana",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Aan Bagus Permana",
    "storeCode": "0353",
    "storeName": "WIKA TOWER II",
    "originalStoreName": "WIKA TOWER II",
    "address": "WIKA Tower 2, Lt. LG (Parkiran motor listrik) Jl. DI. Panjaitan No.Kav 10 1, RT.1/RW.11, Cipinang Cempedak, Kecamatan Jatinegara, Jakarta Timur 13340",
    "areaManager": "Ikhwan Nurfalah",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Aan Bagus Permana",
    "storeCode": "0502",
    "storeName": "LAKSAMANA MALAHAYATI",
    "originalStoreName": "LAKSAMANA MALAHAYATI",
    "address": "Jl. Laksamana Malahayati C Blok C No.06 RT.2/RW.13, Cipinang Muara, Kec. Jatinegara, Jakarta Timur, Jakarta, 13420",
    "areaManager": "Reza Fitriadi",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Aan Bagus Permana",
    "storeCode": "0227",
    "storeName": "JATIWARINGIN",
    "originalStoreName": "JATIWARINGIN",
    "address": "Jalan Jatiwaringin Raya No. A3 RT 008 / RW 07, Kelurahan Cipinang Melayu, Makasar, 13620, Jakarta Timur",
    "areaManager": "Reinaldi",
    "regionalManager": "Ceacillia Rica Ekawati"
  },
  {
    "bestieName": "Aan Bagus Permana",
    "storeCode": "0265",
    "storeName": "MALL BASSURA CITY",
    "originalStoreName": "MALL BASSURA CITY",
    "address": "Ruko Mal Bassura No. RK/05 (samping Mixue) Mall Bassura City, Jl. Jend. Basuki Rahmat, Kel. Cipinang Besar Selatan, Kec. Jatinegara Jaktim 13410",
    "areaManager": "Reza Fitriadi",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Aan Bagus Permana",
    "storeCode": "0184",
    "storeName": "BASSURA CITY (JATINEGARA)",
    "originalStoreName": "BASSURA CITY (JATINEGARA)",
    "address": "Kawasan Superblok Apartemen Bassura City, Tower Heliconia Lantai 1 Zone B, Jatinegara Jakarta Timur 13410",
    "areaManager": "Reza Fitriadi",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Aan Bagus Permana",
    "storeCode": "0409",
    "storeName": "AHMAD YANI BYPASS",
    "originalStoreName": "AHMAD YANI BYPASS",
    "address": "Jl. Jenderal Ahmad Yani No.6 6, RT.6/RW.6, Matraman Jakarta Timur",
    "areaManager": "Reza Fitriadi",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Aan Bagus Permana",
    "storeCode": "0491",
    "storeName": "BUARAN RAYA",
    "originalStoreName": "BUARAN RAYA",
    "address": "Jl. Buaran Raya No.60, Klender, Kec. Duren Sawit,  Jakarta Timur 1347",
    "areaManager": "M Rizki Dharma Subagja",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Aan Bagus Permana",
    "storeCode": "0157",
    "storeName": "HK TOWER (MT HARYONO)",
    "originalStoreName": "HK TOWER (MT HARYONO)",
    "address": "HK Office Tower, Jl. MT Haryono Kav. 7-8, Jatinegara Jakarta Timur 13340",
    "areaManager": "Ikhwan Nurfalah",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Anggi Novita",
    "storeCode": "0002",
    "storeName": "BULUNGAN",
    "originalStoreName": "BULUNGAN",
    "address": "Jalan Raya Bulungan No 18, Kebayoran Baru Jakarta Selatan Kelurahan Kramat Pela, Kecamatan Keb. Baru Jakarta Selatan ( Di depan GOR Bulungan)",
    "areaManager": "Poltak Boy Martins Ramayanto Siburian",
    "regionalManager": "Muhammad Esa Mulya Nugraha"
  },
  {
    "bestieName": "Anggi Novita",
    "storeCode": "0015",
    "storeName": "WOLTER MONGINSIDI",
    "originalStoreName": "WOLTER MONGINSIDI",
    "address": "Jl. Wolter Monginsidi No. 62 Rt.01 Rw.04 Kel. Pegogan Kec. Kebayoran Baru   Jakarta Selatan",
    "areaManager": "Poltak Boy Martins Ramayanto Siburian",
    "regionalManager": "Muhammad Esa Mulya Nugraha"
  },
  {
    "bestieName": "Anggi Novita",
    "storeCode": "0050",
    "storeName": "PONDOK INDAH GOLF APARTEMEN",
    "originalStoreName": "PONDOK INDAH GOLF APARTEMEN",
    "address": "Jl. Metro Pondok Indah Blok Iii Bb, Pondok Indah, Jakarta Selatan, 12310",
    "areaManager": "Amir Ashari",
    "regionalManager": "Muhammad Esa Mulya Nugraha"
  },
  {
    "bestieName": "Anggi Novita",
    "storeCode": "0113",
    "storeName": "MELAWAI",
    "originalStoreName": "MELAWAI",
    "address": "Jl. Melawai Raya No.16 Rt, 004/Rw 01 Melawai Kebayoran Baru Jak sel 12160",
    "areaManager": "Poltak Boy Martins Ramayanto Siburian",
    "regionalManager": "Muhammad Esa Mulya Nugraha"
  },
  {
    "bestieName": "Anggi Novita",
    "storeCode": "0182",
    "storeName": "AHMAD DAHLAN",
    "originalStoreName": "AHMAD DAHLAN",
    "address": "Jl. Gandaria Tengah III No. 01, Kel. Kramat Pela Kec. Kebayoran Baru Kramat Pela Jakarta Selatan 12130",
    "areaManager": "Poltak Boy Martins Ramayanto Siburian",
    "regionalManager": "Muhammad Esa Mulya Nugraha"
  },
  {
    "bestieName": "Anggi Novita",
    "storeCode": "0268",
    "storeName": "TAMAN PURING",
    "originalStoreName": "TAMAN PURING",
    "address": "Jl. Kyai Maja No. 43, Kel. Gunung, Kec. Kebayoran Baru, Jakarta Selatan, 12120",
    "areaManager": "Poltak Boy Martins Ramayanto Siburian",
    "regionalManager": "Muhammad Esa Mulya Nugraha"
  },
  {
    "bestieName": "Anggi Novita",
    "storeCode": "0351",
    "storeName": "RADIO DALAM",
    "originalStoreName": "Radio Dalam",
    "address": "Jl. Radio Dalam Raya No. 2 RT.006/RW.013, (Sebelah Fuji Image Plaza) Kel. Gandaria Utara, Kebayoran Baru, Jakarta Selatan 12140",
    "areaManager": "Amir Ashari",
    "regionalManager": "Muhammad Esa Mulya Nugraha"
  },
  {
    "bestieName": "Anggi Novita",
    "storeCode": "0303",
    "storeName": "PLAZA PONDOK INDAH",
    "originalStoreName": "Plaza Pondok indah",
    "address": "Plaza 1 Pondok Indah Blok UA No 32, Pondok Indah, Jakarta Selatan",
    "areaManager": "Amir Ashari",
    "regionalManager": "Muhammad Esa Mulya Nugraha"
  },
  {
    "bestieName": "Anggi Novita",
    "storeCode": "0091",
    "storeName": "PAKUBUWONO VIEW APARTEMEN",
    "originalStoreName": "PAKUBUWONO VIEW APARTEMEN",
    "address": "Jl. Sultan Iskandar Muda No. 12, Kebayoran Lama, Jl. Nasional 12, Jakarta Selatan, Dki Jakarta, 12240",
    "areaManager": "Adjie Arulan Isnain",
    "regionalManager": "Bop Yacobis Yoseph"
  },
  {
    "bestieName": "Anggi Novita",
    "storeCode": "0053",
    "storeName": "BEJ TOWER (SUDIRMAN)",
    "originalStoreName": "BEJ TOWER (SUDIRMAN)",
    "address": "Jln. Jend. Sudirman Kav 52-53, Jakarta 12190  Indonesia",
    "areaManager": "Angga Syaputra",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Anggi Novita",
    "storeCode": "0531",
    "storeName": "TEROGONG RAYA",
    "originalStoreName": "TEROGONG RAYA",
    "address": "Jl. Terogong Raya No.54, RT.9/RW.10 Cilandak Baru, Kec. Cilandak, Jakarta Selatan",
    "areaManager": "Amir Ashari",
    "regionalManager": "Muhammad Esa Mulya Nugraha"
  },
  {
    "bestieName": "Anggi Novita",
    "storeCode": "0259",
    "storeName": "BOTANICA (PONDOK INDAH)",
    "originalStoreName": "BOTANICA (PONDOK INDAH)",
    "address": "Botanica Apartment, Unit Kios LG Jl. Sultan Iskandar Muda No. 8, Gandaria, Kebayoran Lama, Jakarta Selatan",
    "areaManager": "Adjie Arulan Isnain",
    "regionalManager": "Bop Yacobis Yoseph"
  },
  {
    "bestieName": "Anggi Novita",
    "storeCode": "0246",
    "storeName": "REVENUE TOWER (SCBD)",
    "originalStoreName": "REVENUE TOWER (SCBD)",
    "address": "Jl. Jendral Sudirman Kav. 52-53, Lot 13, Unit Basement 2 Kebayoran Baru, 12190, Jakarta Selatan",
    "areaManager": "Angga Syaputra",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Anggi Novita",
    "storeCode": "0267",
    "storeName": "PACIFIC CENTURY PLACE (SUDIRMA",
    "originalStoreName": "PACIFIC CENTURY PLACE (SUDIRMAN)",
    "address": "#N/A",
    "areaManager": "#N/A",
    "regionalManager": "#N/A"
  },
  {
    "bestieName": "Anggi Novita",
    "storeCode": "0136",
    "storeName": "CAPITAL PLACE (GATOT SUBROTO)",
    "originalStoreName": "CAPITAL PLACE (GATOT SUBROTO)",
    "address": "Capital Place Shop C8 Capital Place Retail Podium Jl. Jendral Gatot Subroto Kav.18 Jakarta Selatan",
    "areaManager": "Amir",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Anggi Novita",
    "storeCode": "0168",
    "storeName": "THE TOWER (GATOT SUBROTO)",
    "originalStoreName": "THE TOWER (GATOT SUBROTO)",
    "address": "The Tower, Jl. Jend Gatot Soebroto Lot 12 B1 Unit B, Setiabudi Jakarta Selatan 12930",
    "areaManager": "Ahid",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Anggi Novita",
    "storeCode": "0057",
    "storeName": "GRAHA NIAGA (SUDIRMAN)",
    "originalStoreName": "GRAHA NIAGA (SUDIRMAN)",
    "address": "Jalan Sudirman Kavling 58",
    "areaManager": "Angga Syaputra",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Anggi Novita",
    "storeCode": "0326",
    "storeName": "ARTHA GRAHA (SUDIRMAN)",
    "originalStoreName": "ARTHA GRAHA (SUDIRMAN)",
    "address": "Gedung Artha Graha, Lantai Basement-1, Jl. Jend. Sudirman Kav. 52-53, RT.5/RW.3, Senayan, Kec. Kebayoran Baru, Jakarta Selatan 12190",
    "areaManager": "Angga Syaputra",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Anggi Novita",
    "storeCode": "0171",
    "storeName": "ENERGY BUILDING (SUDIRMAN)",
    "originalStoreName": "ENERGY BUILDING (SUDIRMAN)",
    "address": "The Energy Building, SCBD lot 11A Jl. Jend. Sudirman kav. 52 – 53, Foodcourt Basement 1 Bakery Counter Kebayoran Baru Jakarta Selatan 12190",
    "areaManager": "Angga Syaputra",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Anggi Novita",
    "storeCode": "0468",
    "storeName": "SULTAN ISKANDAR MUDA",
    "originalStoreName": "SULTAN ISKANDAR MUDA",
    "address": "Jl. Sultan Iskandar Muda No.79 RT.3/RW.5, Kby. Lama Sel., Kec. Kby. Lama Jakarta Selatan, Jakarta",
    "areaManager": "Amir Ashari",
    "regionalManager": "Muhammad Esa Mulya Nugraha"
  },
  {
    "bestieName": "Anggi Novita",
    "storeCode": "0324",
    "storeName": "PALMERAH",
    "originalStoreName": "PALMERAH",
    "address": "Jl. Palmerah Timur No.13 RT.03 RW.01, Kel. Gelora, Kec. Tanah Abang, Jakarta pusat 10270",
    "areaManager": "Irmawati",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Anggi Novita",
    "storeCode": "0455",
    "storeName": "PALMERAH BARAT",
    "originalStoreName": "PALMERAH BARAT",
    "address": "Jl. Palmerah Barat No.106D 2, RT.2/RW.8, Palmerah, Palmerah, Jakarta Barat, Jakarta",
    "areaManager": "Irmawati",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Anggi Novita",
    "storeCode": "0054",
    "storeName": "THE CAPITAL RESIDENCE (SCBD)",
    "originalStoreName": "THE CAPITAL RESIDENCE (SCBD)",
    "address": "Jl Jenderal Sudirman Kav 52-53 Lot 24 Kawasan Niaga Sudirman Scbd",
    "areaManager": "Angga Syaputra",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Anggi Novita",
    "storeCode": "0141",
    "storeName": "SEQUIS TOWER (SCBD)",
    "originalStoreName": "SEQUIS TOWER (SCBD)",
    "address": "JL. Jenderal Sudirman No. 71, Lantai B I ( B 1- 01 A-B ) Kebayoran Baru Jakarta Selatan 12190",
    "areaManager": "Angga Syaputra",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Anggi Novita",
    "storeCode": "0142",
    "storeName": "MENARA SENTRAYA (BLOK M)",
    "originalStoreName": "MENARA SENTRAYA (BLOK M)",
    "address": "Menara Sentraya LG Floor Unit LG - A2 Jl Iskandarsyah II No.2 Melawai, Kebayoran Baru Jakarta 12160",
    "areaManager": "Poltak Boy Martins Ramayanto Siburian",
    "regionalManager": "Muhammad Esa Mulya Nugraha"
  },
  {
    "bestieName": "Anggi Novita",
    "storeCode": "0304",
    "storeName": "BRI II (SUDIRMAN)",
    "originalStoreName": "BRI II (SUDIRMAN)",
    "address": "Gedung Center Park BRI, Lantai Dasar, Suite CP-012 dan CP-012A, Jl. Jenderal Sudirman kav. 44-46, Jakarta",
    "areaManager": "Ardianto Prayogo",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Anggi Novita",
    "storeCode": "0397",
    "storeName": "SENTRAL SENAYAN 3",
    "originalStoreName": "SENTRAL SENAYAN 3",
    "address": "Unit No. 301K GF Sentral Senayan III Jl. Asia Afrika No.8 Gelora Bung Karno-Senayan Jakarta Pusat",
    "areaManager": "Angga Syaputra",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Anggi Novita",
    "storeCode": "0594",
    "storeName": "BLOK M",
    "originalStoreName": "BLOK M",
    "address": "Jl. Panglima Polim No.5, RT 004 RW 001,Melawai Kec. Kby. Baru, Jakarta Selatan",
    "areaManager": "Poltak Boy Martins Ramayanto Siburian",
    "regionalManager": "Esa"
  },
  {
    "bestieName": "Anggi Novita",
    "storeCode": "0607",
    "storeName": "SULTAN HASANUDIN",
    "originalStoreName": "SULTAN HASANUDIN",
    "address": "Jl. Sultan Hasanudin No.52 RT 002 RW 002 Melawai, Kec. Kebayoran Baru Jakarta Selatan, Jakarta",
    "areaManager": "Poltak Boy Martins Ramayanto Siburian",
    "regionalManager": "Esa"
  },
  {
    "bestieName": "Anggi Novita",
    "storeCode": "0552",
    "storeName": "SENOPATI",
    "originalStoreName": "SENOPATI",
    "address": "Jl. Senopati No.33, Senayan, Kec. Kebayoran Baru, Jakarta Selatan",
    "areaManager": "Angga",
    "regionalManager": "Bop Yacobis Yoseph"
  },
  {
    "bestieName": "Aulia Fauziah",
    "storeCode": "0387",
    "storeName": "CITRA RAYA CIKUPA",
    "originalStoreName": "CITRA RAYA CIKUPA",
    "address": "Jl. Ruko Taman Palma Blok G1 No. 29 R Citra Raya Cikupa Tangerang Banten",
    "areaManager": "Hikmatullah",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Aulia Fauziah",
    "storeCode": "0214",
    "storeName": "PERMATA HIJAU SUITES APARTEMEN",
    "originalStoreName": "PERMATA HIJAU SUITES APARTEMEN",
    "address": "Jl. Raya Kebayoran Lama no. 55 Rt/Rw : 008/011, Kel.Grogol Utara, Kec. Kebayoran Lama, Jakarta Selatan 12210",
    "areaManager": "Abdul Khair",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Aulia Fauziah",
    "storeCode": "0280",
    "storeName": "PAKUBUWONO SPRING APARTEMEN",
    "originalStoreName": "PAKUBUWONO SPRING APARTEMEN",
    "address": "Apartment Pakubuwono Spring, basement 2 - Tower Applewood, Jl. Teuku Nyak Arief No.9, RT.6/RW.2, Kel. Grogol Selatan, Kec. Kebayoran Lama, Jakarta Selatan 12220",
    "areaManager": "Adjie Arulan Isnain",
    "regionalManager": "Bop Yacobis Yoseph"
  },
  {
    "bestieName": "Aulia Fauziah",
    "storeCode": "0515",
    "storeName": "CILEDUG RAYA 2",
    "originalStoreName": "CILEDUG RAYA 2",
    "address": "Jl. Ciledug Raya No.23 A-B, RT.6/RW.5 Cipulir, Kec.  Kby. Lama, Jakarta Selatan Jakarta",
    "areaManager": "Aisyah",
    "regionalManager": "Bop Yacobis Yoseph"
  },
  {
    "bestieName": "Aulia Fauziah",
    "storeCode": "0370",
    "storeName": "BANGKA RAYA",
    "originalStoreName": "BANGKA RAYA",
    "address": "Jl. Bangka Raya No.31, RT 05/RW 05 Kel. Pela Mampang, Kec.Mampang Prapatan Jakarta Selatan",
    "areaManager": "Amir",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Aulia Fauziah",
    "storeCode": "0036",
    "storeName": "SUMMITMAS 2 (SUDIRMAN)",
    "originalStoreName": "SUMMITMAS 2 (SUDIRMAN)",
    "address": "Kav. 61 - 62, Gedung Summitmas 2, Jl. Jend. Sudirman, Senayan, Kby. Baru, Kota Jakarta Selatan, Daerah Khusus Ibukota Jakarta 12190",
    "areaManager": "Angga Syaputra",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Aulia Fauziah",
    "storeCode": "0592",
    "storeName": "SRENGSENG RAYA",
    "originalStoreName": "SRENGSENG RAYA",
    "address": "Jl. Srengseng Raya No.33A-33B, RT.4/RW.3 Kel. Srengseng, Kec. Kembangan,  Jakarta Barat",
    "areaManager": "Aisyah",
    "regionalManager": "Bop Yacobis Yoseph"
  },
  {
    "bestieName": "Aulia Fauziah",
    "storeCode": "0380",
    "storeName": "CILEDUG RAYA",
    "originalStoreName": "CILEDUG RAYA",
    "address": "Ruko Ciledug Blok A Jl. raya Ciledug No.4 Pertukangan Utara Pesanggrahan Jakarta Selatan",
    "areaManager": "Aisyah",
    "regionalManager": "Bop Yacobis Yoseph"
  },
  {
    "bestieName": "Aulia Fauziah",
    "storeCode": "0585",
    "storeName": "RADEN FATAH",
    "originalStoreName": "RADEN FATAH",
    "address": "Jl. Raden Patah No.17d, RT.002/RW.008 Kel. Parung Serab, Kec. Ciledug, Tangerang",
    "areaManager": "Aisyah",
    "regionalManager": "Bop Yacobis Yoseph"
  },
  {
    "bestieName": "Aulia Fauziah",
    "storeCode": "0155",
    "storeName": "MANGKULUHUR CITY (GATOT SUBROT",
    "originalStoreName": "MANGKULUHUR CITY (GATOT SUBROTO)",
    "address": "#N/A",
    "areaManager": "#N/A",
    "regionalManager": "#N/A"
  },
  {
    "bestieName": "Aulia Fauziah",
    "storeCode": "0313",
    "storeName": "ELECTRONIC CITY CINERE",
    "originalStoreName": "ELECTRONIC CITY CINERE",
    "address": "Electronic City, JI. Cinere Raya Blok MB No. 10, Cinere, Depok 16514",
    "areaManager": "Adjie Arulan Isnain",
    "regionalManager": "Bop Yacobis Yoseph"
  },
  {
    "bestieName": "Aulia Fauziah",
    "storeCode": "0416",
    "storeName": "JOGLO RAYA",
    "originalStoreName": "JOGLO RAYA",
    "address": "Jl. Joglo Raya No.88, RT.7/RW.3, Joglo, Kembangan Jakarta Barat",
    "areaManager": "Aisyah",
    "regionalManager": "Bop Yacobis Yoseph"
  },
  {
    "bestieName": "Aulia Fauziah",
    "storeCode": "0067",
    "storeName": "GRIYA NIAGA (BINTARO)",
    "originalStoreName": "GRIYA NIAGA (BINTARO)",
    "address": "Jl.Wahid Hasyim Blok B4 No.3Bintaro Jaya Sektor 7 Tangerang",
    "areaManager": "Adjie Arulan Isnain",
    "regionalManager": "Bop Yacobis Yoseph"
  },
  {
    "bestieName": "Aulia Fauziah",
    "storeCode": "0079",
    "storeName": "SEMANGGI APARTEMEN",
    "originalStoreName": "SEMANGGI APARTEMEN",
    "address": "Jl. Jend. Gatot Subroto Kav. 53 B, Daerah Khusus Ibukota Jakarta 12190",
    "areaManager": "Abdul Khair",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Aulia Fauziah",
    "storeCode": "0385",
    "storeName": "TELAGA BESTARI",
    "originalStoreName": "TELAGA BESTARI",
    "address": "Perum Telaga Bestari Jl. Taman Palem Raya F VIII No.21, Wana Kerta, Kec. Sindang Jaya, Kabupaten Tangerang, Banten 15540",
    "areaManager": "Hikmatullah",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Aulia Fauziah",
    "storeCode": "0222",
    "storeName": "HOTEL CITRADREAM BINTARO",
    "originalStoreName": "HOTEL CITRADREAM BINTARO",
    "address": "Hotel Citradream Bintaro, Jalan Bintaro Utama III Sektor 3A, Pondok Karya, Unit Lantai 1, Pondok Aren, 15225, Tangerang Selatan",
    "areaManager": "Adjie Arulan Isnain",
    "regionalManager": "Bop Yacobis Yoseph"
  },
  {
    "bestieName": "Aulia Fauziah",
    "storeCode": "0177",
    "storeName": "BINTARO PARK VIEW (BINTARO)",
    "originalStoreName": "BINTARO PARK VIEW (BINTARO)",
    "address": "Jl. Bintaro Permai Raya No. 34, Tower A - Lantai 1 Pesanggrahan Jakarta Selatan 12330",
    "areaManager": "Aisyah",
    "regionalManager": "Bop Yacobis Yoseph"
  },
  {
    "bestieName": "Aulia Fauziah",
    "storeCode": "0339",
    "storeName": "BINTARO SEKTOR 7",
    "originalStoreName": "BINTARO SEKTOR 7",
    "address": "Jl. Moh. Husni Thamrin Blok G-05, Pondok Jaya, Pondok Aren Tangerang Selatan, Banten 15222",
    "areaManager": "Adjie Arulan Isnain",
    "regionalManager": "Bop Yacobis Yoseph"
  },
  {
    "bestieName": "Aulia Fauziah",
    "storeCode": "0373",
    "storeName": "CEGER RAYA",
    "originalStoreName": "CEGER RAYA",
    "address": "Jl.Ceger Raya No.11 D -11 F, RT.002/RW.004, Jurangmangu Timur, Pondok Aren, Tangerang Selatan",
    "areaManager": "Aisyah",
    "regionalManager": "Bop Yacobis Yoseph"
  },
  {
    "bestieName": "Aulia Fauziah",
    "storeCode": "0185",
    "storeName": "VETERAN",
    "originalStoreName": "Veteran",
    "address": "Jl. RC. Veteran K-8 Tanah Kusir, Pesanggrahan Jakarta Selatan 12330",
    "areaManager": "Aisyah",
    "regionalManager": "Bop Yacobis Yoseph"
  },
  {
    "bestieName": "Aulia Fauziah",
    "storeCode": "0434",
    "storeName": "KESEHATAN RAYA",
    "originalStoreName": "KESEHATAN RAYA",
    "address": "Jl. Kesehatan Raya No.10, RT.3/RW.6, Bintaro, Pesanggrahan, Kota Jakarta Selatan, Jakarta",
    "areaManager": "Adjie Arulan Isnain",
    "regionalManager": "Bop Yacobis Yoseph"
  },
  {
    "bestieName": "Aulia Fauziah",
    "storeCode": "0596",
    "storeName": "ARUMAYA FINANCIAL CENTER",
    "originalStoreName": "ARUMAYA FINANCIAL CENTER",
    "address": "Arumaya Financial Center Office Unit No. 2-05 lt 2 Jl.RA Kartini,Jl.Lebak Bulus 1 Lebak Bulus, Cilandak, Jakarta Selatan",
    "areaManager": "Amir Ashari",
    "regionalManager": "Muhammad Esa Mulya Nugraha"
  },
  {
    "bestieName": "Aulia Fauziah",
    "storeCode": "0398",
    "storeName": "BENDUNGAN WALAHAR",
    "originalStoreName": "BENDUNGAN WALAHAR",
    "address": "Jl. Bendungan Walahar No.34 Bendungan Hilir, tanah abang Bendungan Hilir, tanah abang",
    "areaManager": "Ardianto Prayogo",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Aulia Fauziah",
    "storeCode": "0578",
    "storeName": "CILEDUG RAYA 3",
    "originalStoreName": "CILEDUG RAYA 3",
    "address": "Jl. Ciledug Raya 002 RT.003/RW.001, Larangan Utara Kec. Larangan, Tangerang",
    "areaManager": "Aisyah",
    "regionalManager": "Bop Yacobis Yoseph"
  },
  {
    "bestieName": "Aulia Fauziah",
    "storeCode": "0581",
    "storeName": "SPBU BP ANTASARI",
    "originalStoreName": "SPBU BP ANTASARI",
    "address": "Jl. Pangeran Antasari No.12, RT.6/RW.2 Cipete Utara, Kec. Cilandak, Jakarta Selatan",
    "areaManager": "Adjie Arulan Isnain",
    "regionalManager": "Bop Yacobis Yoseph"
  },
  {
    "bestieName": "Aulia Fauziah",
    "storeCode": "0160",
    "storeName": "MRT LEBAK BULUS",
    "originalStoreName": "MRT LEBAK BULUS",
    "address": "Stasiun MRT Lebak Bulus, Jl. Lebak Bulus Raya No.3, RT.3/RW.2, Unit LBB 02, Cilandak Jakarta Selatan 12440",
    "areaManager": "Eko Diyantoro",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Aulia Fauziah",
    "storeCode": "0152",
    "storeName": "POIN SQUARE",
    "originalStoreName": "POIN SQUARE",
    "address": "Jl. R.A Kartini No.1 (Shopping Mall & Apartment) Lantai UG No. 59-63, Lebak Bulus Cilandak  Jakarta Selatan 12440",
    "areaManager": "Eko Diyantoro",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Aulia Fauziah",
    "storeCode": "0593",
    "storeName": "BINTARO RAYA",
    "originalStoreName": "BINTARO RAYA",
    "address": "Jl. Bintaro Raya No.21B-C, RT.011/RW 010Kel. Kby. Lama Utara, Kec. Kby Lama Jakarta Selatan, Jakarta",
    "areaManager": "Adjie Arulan Isnain",
    "regionalManager": "Bop Yacobis Yoseph"
  },
  {
    "bestieName": "Aulia Fauziah",
    "storeCode": "0600",
    "storeName": "SPBU BP RADIO DALAM",
    "originalStoreName": "SPBU BP RADIO DALAM",
    "address": "Jl. Margaguna Raya No.4, RT.4/RW.11,Gandaria Utara, Kec. Kby. Baru, Jakarta Selatan",
    "areaManager": "Amir",
    "regionalManager": "Esa"
  },
  {
    "bestieName": "Aulia Fauziah",
    "storeCode": "0636",
    "storeName": "SPBU PERTAMINA CILEDUG",
    "originalStoreName": "SPBU PERTAMINA CILEDUG",
    "address": "Jl. Ciledug Raya, RT.2/RW.4 Petukangan Selatan, Kec. Pesanggrahan Jakarta Selatan",
    "areaManager": "Aisyah",
    "regionalManager": "Bop Yacobis Yoseph"
  },
  {
    "bestieName": "Aulia Fauziah",
    "storeCode": "0626",
    "storeName": "GANDARIA",
    "originalStoreName": "GANDARIA",
    "address": "Jl. KH. Moh Syafi'i Hadzami No 70 RT07RW06 Kebayoran Lama Utara, Kec.Kebayoran Lama Jakarta Selatan",
    "areaManager": "Amir",
    "regionalManager": "Esa"
  },
  {
    "bestieName": "Bagus Pradika",
    "storeCode": "0135",
    "storeName": "WISMA MULIA 2 (GATOT SUBROTO)",
    "originalStoreName": "WISMA MULIA 2 (GATOT SUBROTO)",
    "address": "Wisma Mulia 2 Suite G-05 Jl. Jendral Gatot SubrotoNo.40 Jakarta 12710",
    "areaManager": "Amir",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Bagus Pradika",
    "storeCode": "0565",
    "storeName": "WISMA BHAKTI MULYA",
    "originalStoreName": "WISMA BHAKTI MULYA",
    "address": "Jl. Kramat Raya No.160, RT.2/RW.2, Kenari Kec. Senen,  Jakarta Pusat",
    "areaManager": "Taufiq Qurohman",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Bagus Pradika",
    "storeCode": "0262",
    "storeName": "CEMPAKA PUTIH TENGAH",
    "originalStoreName": "CEMPAKA PUTIH TENGAH",
    "address": "Jl. Cempaka Putih Tengah I No. 3 Ruko B&C, RT. 009/007, Cempaka Putih Timur, Kec. Cempaka Putih Jakarta Pusat 10510",
    "areaManager": "Reza Fitriadi",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Bagus Pradika",
    "storeCode": "0299",
    "storeName": "MENARA DANAREKSA (GAMBIR)",
    "originalStoreName": "MENARA DANAREKSA (GAMBIR)",
    "address": "Menara Danareksa, Lantai P1, Jl.  Medan Merdeka Selatan No. 14, Jakarta Pusat.",
    "areaManager": "Rahmat Nopriansyah",
    "regionalManager": "Ceacillia Rica Ekawati"
  },
  {
    "bestieName": "Bagus Pradika",
    "storeCode": "0377",
    "storeName": "KEMENTERIAN PARIWISATA",
    "originalStoreName": "KEMENTERIAN PARIWISATA",
    "address": "Gedung Sapta Pesona Lt. 1, Jl. Medan Merdeka Barat No.17 RT.2/RW.3, Gambir, Kecamatan Gambir, Jakarta Pusat 10110",
    "areaManager": "Irmawati",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Bagus Pradika",
    "storeCode": "0558",
    "storeName": "CIDENG BARAT",
    "originalStoreName": "CIDENG BARAT",
    "address": "Jl. Cideng Barat No.88A 4, RT.14/RW.1, Cideng, Kec. Gambir, Jakarta Pusat, Jakarta , 10150",
    "areaManager": "Muhammad Fadil",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Bagus Pradika",
    "storeCode": "0538",
    "storeName": "TANAH TINGGI TIMUR",
    "originalStoreName": "TANAH TINGGI TIMUR",
    "address": "Jl. Tanah Tinggi Timur No. 8 RT 005 RW 002 Harapan Mulia, Kemayoran, Jakarta Pusat",
    "areaManager": "Irmawati",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Bagus Pradika",
    "storeCode": "0277",
    "storeName": "HOTEL EMPORIUM PECENONGAN",
    "originalStoreName": "HOTEL EMPORIUM PECENONGAN",
    "address": "Jl. Batu Tulis X 4-A, Rt/Rw : 002/03, Kel/Kec : Kebon Kelapa/Gambir, Kota Jakarta Pusat, Jakarta, DKI Jakarta, 10120",
    "areaManager": "Irmawati",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Bagus Pradika",
    "storeCode": "0546",
    "storeName": "MANDIRI DIGITAL TOWER",
    "originalStoreName": "MANDIRI DIGITAL TOWER",
    "address": "Letjen S. Parman St, RT.12/RW.6, Tomang, Grogol petamburan, Jakarta Barat, Jakarta, 11440",
    "areaManager": "Muhammad Fadil",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Bagus Pradika",
    "storeCode": "0325",
    "storeName": "MERIAL TOWER RS PELNI",
    "originalStoreName": "MERIAL TOWER RS PELNI",
    "address": "MERIAL Tower RS PELNI, Lantai 2, Retail No. 4, JI. K.S. Tubun No.92-94, Slipi, Kec. Palmerah, Jakarta Barat 11410",
    "areaManager": "Abdul Khair",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Bagus Pradika",
    "storeCode": "0411",
    "storeName": "CENTRAL PARK APARTEMEN",
    "originalStoreName": "CENTRAL PARK APARTEMEN",
    "address": "Kav, Letjen S. Parman St No.28, RT.8/RW.8, Tanjung Duren, Grogol petamburan, Jakarta Barat",
    "areaManager": "Muhammad Fadil",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Bagus Pradika",
    "storeCode": "0499",
    "storeName": "TANJUNG DUREN 2",
    "originalStoreName": "TANJUNG DUREN 2",
    "address": "Jl. Tanjung Duren Raya Blok N Kav No 359 B-C, Tj. Duren Utara, Grogol petamburan, Jakarta Barat, Jakarta, 11470",
    "areaManager": "Muhammad Fadil",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Bagus Pradika",
    "storeCode": "0006",
    "storeName": "TANJUNG DUREN",
    "originalStoreName": "TANJUNG DUREN",
    "address": "Jl. Tanjung Duren Raya No 1 ,Grogol Petamburan ,Jakarta Barat ,Dki 11510",
    "areaManager": "Muhammad Fadil",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Bagus Pradika",
    "storeCode": "0169",
    "storeName": "GROGOL",
    "originalStoreName": "GROGOL",
    "address": "Jl. Dr. Susilo Raya No. 26A, Grogol Petamburan Jakarta Barat 11450",
    "areaManager": "Muhammad Fadil",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Bagus Pradika",
    "storeCode": "0345",
    "storeName": "TOMANG RAYA",
    "originalStoreName": "TOMANG RAYA",
    "address": "Jl.Mandala Raya No.7 RT.001/002, Tomang, Grogol Petamburan Jakarta Barat 11440",
    "areaManager": "Muhammad Fadil",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Bagus Pradika",
    "storeCode": "0292",
    "storeName": "GREEN VILLE",
    "originalStoreName": "GREEN VILLE",
    "address": "Komplek Green Ville Blok BK No. 3A-3B , RT/RW : 009/014, Duri Kepa, Kebon Jeruk, Jakarta Barat",
    "areaManager": "Muhammad Fadil",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Bagus Pradika",
    "storeCode": "0381",
    "storeName": "ARJUNA UTARA",
    "originalStoreName": "ARJUNA UTARA",
    "address": "Ruko depan RS UKRIDA, sisi, Ruko Tomang Tol Jl. Arjuna Utara No.8E-F Duri Kepa Kebon Jeruk Jakarta Barat",
    "areaManager": "Rohayati",
    "regionalManager": "Kamaludin"
  },
  {
    "bestieName": "Bagus Pradika",
    "storeCode": "0523",
    "storeName": "ARJUNA SELATAN",
    "originalStoreName": "ARJUNA SELATAN",
    "address": "Jl. Arjuna Selatan No.28, RT 002/RW 012 Kebon Jeruk,  Kec. Kb. Jeruk, Jakarta Barat",
    "areaManager": "Rohayati",
    "regionalManager": "Kamaludin"
  },
  {
    "bestieName": "Bagus Pradika",
    "storeCode": "0080",
    "storeName": "MENARA KEBUN JERUK APARTEMEN",
    "originalStoreName": "MENARA KEBUN JERUK APARTEMEN",
    "address": "Jl Arjuna Utara No 16 Rt 01/002 Kec Kebon Jeruk, Jakarta Barat 11510",
    "areaManager": "Rohayati",
    "regionalManager": "Kamaludin"
  },
  {
    "bestieName": "Bagus Pradika",
    "storeCode": "0132",
    "storeName": "AKR TOWER (KEBON JERUK)",
    "originalStoreName": "AKR TOWER (KEBON JERUK)",
    "address": "AKR Tower Galery West Level Ground Floor unit 06  Jl. Panjang No. 5 Kebon Jeruk Jakarta Barat 11530",
    "areaManager": "Rohayati",
    "regionalManager": "Kamaludin"
  },
  {
    "bestieName": "Bagus Pradika",
    "storeCode": "0501",
    "storeName": "PERJUANGAN KB. JERUK",
    "originalStoreName": "PERJUANGAN KB. JERUK",
    "address": "Jl. Perjuangan No.31-32, RT.7/RW.2, Kel, Kec. Kb. Jeruk, Jakarta Barat, Jakarta, 11530",
    "areaManager": "Rohayati",
    "regionalManager": "Kamaludin"
  },
  {
    "bestieName": "Bagus Pradika",
    "storeCode": "0404",
    "storeName": "TAMAN KOTA",
    "originalStoreName": "TAMAN KOTA",
    "address": "Jl. Perumahan Taman Kota No. 1 blok E4 Kembangan Jakarta Barat",
    "areaManager": "Muhamad Ismail",
    "regionalManager": "Kamaludin"
  },
  {
    "bestieName": "Bagus Pradika",
    "storeCode": "0361",
    "storeName": "TUGU TANI",
    "originalStoreName": "TUGU TANI",
    "address": "JL. H.M.I Ridwan Rais 7-B (Depan Tugu Tani) Jakarta Pusat",
    "areaManager": "Taufiq Qurohman",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Bagus Pradika",
    "storeCode": "0335",
    "storeName": "CEMPAKA PUTIH RAYA",
    "originalStoreName": "CEMPAKA PUTIH RAYA",
    "address": "Jl. Cempaka Putih Raya No. 102, RT.6/RW.6 Kec. Cempaka Putih, Jakarta Pusat 10510",
    "areaManager": "Reza Fitriadi",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Bagus Pradika",
    "storeCode": "0211",
    "storeName": "MALL GRAND INDONESIA",
    "originalStoreName": "MALL GRAND INDONESIA",
    "address": "Grand Indonesia - West Mall Jl. M.H. Thamrin No.1, RT.1/RW.5, Kb. MeLevel 5th Floor, Shop Unit WM-5-IFC-43 Jakarta Pusat",
    "areaManager": "Lian Rush",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Bagus Pradika",
    "storeCode": "0417",
    "storeName": "KANTIN GRAND INDONESIA WEST MALL",
    "originalStoreName": "KANTIN GRAND INDONESIA WEST MALL",
    "address": "Grand Indonesia, West Mall LG, Jl. M.H. Thamrin No.1, Kb. Melati, Tanah Abang, Jakarta Pusat",
    "areaManager": "Lian Rush",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Cindy Silvia Sahyu",
    "storeCode": "0323",
    "storeName": "LIPPO MALL PURI",
    "originalStoreName": "LIPPO MALL PURI",
    "address": "Lippo Mall Puri, Lantai / unit : LG-IA-02, Jl. Puri Indah Raya, RT.3/RW.2, Kembangan Selatan, Kec. Kembangan, Jakarta Barat 11610",
    "areaManager": "Rohayati",
    "regionalManager": "Kamaludin"
  },
  {
    "bestieName": "Cindy Silvia Sahyu",
    "storeCode": "0386",
    "storeName": "PANJANG ARTERI",
    "originalStoreName": "PANJANG ARTERI",
    "address": "Jl. Panjang Arteri Klp. Dua Raya No.2c, RT.4/RW.3 Kebon Jeruk Jakarta Barat",
    "areaManager": "Abdul Khair",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Cindy Silvia Sahyu",
    "storeCode": "0344",
    "storeName": "BUDI RAYA KEMANGGISAN",
    "originalStoreName": "BUDI RAYA KEMANGGISAN",
    "address": "Jl. Budi Raya No.7H RT. 001/009, Kel. Kemanggisan, Kec. Palmerah  Jakarta Barat 11530",
    "areaManager": "Abdul Khair",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Cindy Silvia Sahyu",
    "storeCode": "0422",
    "storeName": "MERCU BUANA",
    "originalStoreName": "MERCU BUANA",
    "address": "Jl. Meruya Selatan No.14A, RT.1/RW.2 Meruya Sel, Kembangan Kota Jakarta Barat",
    "areaManager": "Aisyah",
    "regionalManager": "Bop Yacobis Yoseph"
  },
  {
    "bestieName": "Cindy Silvia Sahyu",
    "storeCode": "0403",
    "storeName": "MERUYA ILLIR",
    "originalStoreName": "MERUYA ILLIR",
    "address": "Jl. Meruya Ilir Raya No.H-1, Meruya Utara Kembangan Jakarta Barat",
    "areaManager": "Rohayati",
    "regionalManager": "Kamaludin"
  },
  {
    "bestieName": "Cindy Silvia Sahyu",
    "storeCode": "0166",
    "storeName": "PURI ORCHARD (PURI INDAH)",
    "originalStoreName": "PURI ORCHARD (PURI INDAH)",
    "address": "Apartemen Puri Orchard Ruko G No. 23 Jl. Lingkar Luar Barat/Jl. Al-Barkah, Cengkareng Jakarta Barat 11740",
    "areaManager": "Muhamad Ismail",
    "regionalManager": "Kamaludin"
  },
  {
    "bestieName": "Cindy Silvia Sahyu",
    "storeCode": "0395",
    "storeName": "METLAND PURI CIPONDOH",
    "originalStoreName": "METLAND PURI CIPONDOH",
    "address": "Jl. Puri Utama, RT. 004/RW. 008, Petir, Cipondoh Tangerang Banten",
    "areaManager": "Ahmad Subhan Maulana",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Cindy Silvia Sahyu",
    "storeCode": "0551",
    "storeName": "KRESEK RAYA",
    "originalStoreName": "KRESEK RAYA",
    "address": "Jl. Kresek Raya, Kom. Kosambi Baru Blok E No 2 Duri Kosambi, Kec. Cengkareng, Jakarta Barat",
    "areaManager": "Muhamad Ismail",
    "regionalManager": "Kamaludin"
  },
  {
    "bestieName": "Cindy Silvia Sahyu",
    "storeCode": "0127",
    "storeName": "CIPUTRA PURI TRISULA (PURI IND",
    "originalStoreName": "CIPUTRA PURI TRISULA (PURI IND",
    "address": "Tokopedia Care Tower - Ciputra International Office Area G-02 & G-03  Jalan Lingkar Luar Barat Blok A No. 1 Jakarta Barat",
    "areaManager": "Muhamad Ismail",
    "regionalManager": "Kamaludin"
  },
  {
    "bestieName": "Cindy Silvia Sahyu",
    "storeCode": "0382",
    "storeName": "TAMAN PERMATA BUANA",
    "originalStoreName": "TAMAN PERMATA BUANA",
    "address": "Ruko Taman Permata Buana, Jl. Pulau Bira Raya Blok D1 No. 16 Kec. Kembangan, Jakarta Barat",
    "areaManager": "Rohayati",
    "regionalManager": "Kamaludin"
  },
  {
    "bestieName": "Cindy Silvia Sahyu",
    "storeCode": "0472",
    "storeName": "PERMATA BUANA 2",
    "originalStoreName": "PERMATA BUANA 2",
    "address": "Jl. Kembangan Utama Blok E6 No. 31, Kembangan, Jakarta Barat, Jakarta, 11610",
    "areaManager": "Rohayati",
    "regionalManager": "Kamaludin"
  },
  {
    "bestieName": "Cindy Silvia Sahyu",
    "storeCode": "0383",
    "storeName": "TAMAN SEMANAN",
    "originalStoreName": "TAMAN SEMANAN",
    "address": "Ruko Taman Semanan Indah, Jl.Dharma Kencana Blok C No.47, RT.8/11, Duri Kosambi, Kecamatan Cengkareng Jakarta Barat",
    "areaManager": "Muhamad Ismail",
    "regionalManager": "Kamaludin"
  },
  {
    "bestieName": "Cindy Silvia Sahyu",
    "storeCode": "0517",
    "storeName": "RADEN SALEH RAYA TGR",
    "originalStoreName": "RADEN SALEH RAYA TGR",
    "address": "Jl. Raden Saleh No.18, RT.01/RW.03, Karang Tengah Kec. Ciledug, Kota Tangerang Banten",
    "areaManager": "Aisyah",
    "regionalManager": "Bop Yacobis Yoseph"
  },
  {
    "bestieName": "Cindy Silvia Sahyu",
    "storeCode": "0483",
    "storeName": "KARANG TENGAH",
    "originalStoreName": "KARANG TENGAH",
    "address": "Jl. Raden Saleh No.07, RT.001/RW.005 Karang Mulya, Karang Tengah, Tangerang, Banten, 15157",
    "areaManager": "Aisyah",
    "regionalManager": "Bop Yacobis Yoseph"
  },
  {
    "bestieName": "Cindy Silvia Sahyu",
    "storeCode": "0567",
    "storeName": "HASYIM ASHARI CIPONDOH",
    "originalStoreName": "HASYIM ASHARI CIPOND",
    "address": "Jl. KH. Hasyim Ashari No.47, RT.002/RW.009 Cipondoh, Kec. Cipondoh, Tangerang",
    "areaManager": "Ahmad Subhan Maulana",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Cindy Silvia Sahyu",
    "storeCode": "0449",
    "storeName": "PORIS PARADISE",
    "originalStoreName": "PORIS PARADISE",
    "address": "Jl. Gerbang Poris Indah B11/8 Poris Gaga Kec, Batu Cepet, Kota Tangerang Banten",
    "areaManager": "Ahmad Subhan Maulana",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Cindy Silvia Sahyu",
    "storeCode": "0196",
    "storeName": "WEST VISTA (KOSAMBI)",
    "originalStoreName": "WEST VISTA (KOSAMBI)",
    "address": "West Vista Apartemen Jl. Lingkar Luar No.08, Duri Kosambi Unit Shophouse T1 - 42 & C1- 43, Cengkareng Jakarta Barat 11730",
    "areaManager": "Muhamad Ismail",
    "regionalManager": "Kamaludin"
  },
  {
    "bestieName": "Cindy Silvia Sahyu",
    "storeCode": "0473",
    "storeName": "TAMAN MAKAM PAHLAWAN TARUNA",
    "originalStoreName": "TAMAN MAKAM PAHLAWAN TARUNA",
    "address": "Jl. Taman Makam Pahlawan Taruna RT.006/RW.011, Sukasari, Tangerang Banten",
    "areaManager": "Ahmad Subhan Maulana",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Cindy Silvia Sahyu",
    "storeCode": "0433",
    "storeName": "HOS COKROAMINOTO",
    "originalStoreName": "HOS COKROAMINOTO",
    "address": "Jl. HOS Cokroaminoto No.38 RT.002/RW.006, Sudimara Timur, Kec. Ciledug, Tangerang - Banten",
    "areaManager": "Aisyah",
    "regionalManager": "Bop Yacobis Yoseph"
  },
  {
    "bestieName": "Cindy Silvia Sahyu",
    "storeCode": "0495",
    "storeName": "BOULEVARD GRAHA RAYA",
    "originalStoreName": "BOULEVARD GRAHA RAYA",
    "address": "Jl. Boulevard Graha Raya Blok N1 No.29 Paku Jaya, Kec. Serpong Utara, Tangerang Selatan Banten",
    "areaManager": "Ahmad Subhan Maulana",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Cindy Silvia Sahyu",
    "storeCode": "0489",
    "storeName": "VILLA MELATI MAS RAYA",
    "originalStoreName": "VILLA MELATI MAS RAYA",
    "address": "Jl. Villa Melati Mas Raya blok C-1/6, Jelupang Kec. Serpong Utara, Kota Tangerang Selatan Banten",
    "areaManager": "Muhammad Alif",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Cindy Silvia Sahyu",
    "storeCode": "0203",
    "storeName": "PURI INDAH FINANCIAL TOWER",
    "originalStoreName": "PURI INDAH FINANCIAL TOWER",
    "address": "Puri Indah Financial Tower (PIFT), Jl. Puri Lingkar Dalam Blok T8, Lantai Dasar Unit No. 09,Kembangan Selatan Jakarta Barat 11610",
    "areaManager": "Rohayati",
    "regionalManager": "Kamaludin"
  },
  {
    "bestieName": "Cindy Silvia Sahyu",
    "storeCode": "0368",
    "storeName": "PESANGGRAHAN",
    "originalStoreName": "PESANGGRAHAN",
    "address": "Jl. Pesanggrahan No.63A & 63B, Kembangan Selatan, Kembangan, Jakarta Barat",
    "areaManager": "Rohayati",
    "regionalManager": "Kamaludin"
  },
  {
    "bestieName": "Cindy Silvia Sahyu",
    "storeCode": "0492",
    "storeName": "BERINGIN RAYA",
    "originalStoreName": "BERINGIN RAYA",
    "address": "Jl. Beringin Raya No.2, Nusa Jaya Karawaci, Tangerang, Banten",
    "areaManager": "Hikmatullah",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Cindy Silvia Sahyu",
    "storeCode": "0340",
    "storeName": "KOMPAS (PALMERAH SELATAN)",
    "originalStoreName": "KOMPAS (PALMERAH SELATAN)",
    "address": "Gedung Kompas Gramedia Jl. Palmerah Selatan No.22-28, Kel. Gelora, Kec. Tanah Abang, Jakarta Pusat, 10270",
    "areaManager": "Irmawati",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Cindy Silvia Sahyu",
    "storeCode": "0554",
    "storeName": "KEDOYA PESING",
    "originalStoreName": "KEDOYA PESING",
    "address": "Jl. Kedoya Pesing No.6, RT.2/RW.2, Kedoya Selatan, Kec. Kebon Jeruk, Jakarta Barat, Jakarta, 11520",
    "areaManager": "Abdul Khair",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Cindy Silvia Sahyu",
    "storeCode": "0471",
    "storeName": "KS TUBUN",
    "originalStoreName": "KS TUBUN",
    "address": "Jl. K.S. Tubun No.78, RT.1/RW.1, Slipi, Kec. Palmerah, Jakarta Barat 11410",
    "areaManager": "Abdul Khair",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Cindy Silvia Sahyu",
    "storeCode": "0598",
    "storeName": "HAJI LEBAR",
    "originalStoreName": "HAJI LEBAR",
    "address": "Jl. H. Lebar No.4 Blok.99, Meruya Utara,Kec. Kembangan, Jakarta Barat",
    "areaManager": "Aisyah",
    "regionalManager": "Bop Yacobis Yoseph"
  },
  {
    "bestieName": "Cindy Silvia Sahyu",
    "storeCode": "0611",
    "storeName": "BANJAR WIJAYA AZORES",
    "originalStoreName": "BANJAR WIJAYA AZORES",
    "address": "Jl. Wijaya Kusuma Perum Banjar WijayaRuko Azores No.B7D/18-B7D/19 RT 003/RW017, Poris Plawad Indah Kec.Cipondoh, Tangerang",
    "areaManager": "Subhan",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Cindy Silvia Sahyu",
    "storeCode": "0656",
    "storeName": "SLIPI KEMANGGISAN",
    "originalStoreName": "Slipi Kemanggisan",
    "address": "Jl. Kemanggisan Utama Raya, RT 001 RW 02, Kelurahan Kemanggisan Kecamatan Pal Merah, Jakarta Barat",
    "areaManager": "Abdul Khair",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Cindy Silvia Sahyu",
    "storeCode": "0633",
    "storeName": "BUDI RAYA KEMANGGISAN 2",
    "originalStoreName": "Budi Raya Kemanggisan 2",
    "address": "Jl. Budi Raya No.3B-3C, RT.1/RW.9 Kemanggisan Kec. Palmerah, Jakarta Barat",
    "areaManager": "Abdul Khair",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Cindy Silvia Sahyu",
    "storeCode": "0645",
    "storeName": "DURI KOSAMBI RAYA",
    "originalStoreName": "DURI KOSAMBI",
    "address": "Jl. Raya Duri Kosambi, RT.3/RW.7, Duri Kosambi Kec. Cengkareng, Jakarta Barat",
    "areaManager": "Ismail",
    "regionalManager": "Variz"
  },
  {
    "bestieName": "Edi Sukarno",
    "storeCode": "0556",
    "storeName": "BOSIH RAYA",
    "originalStoreName": "BOSIH RAYA",
    "address": "Jl. Bosih Raya No.6, RT.6/RW.7,Wanasari Kec. Cibitung, Kab. Bekasi Jawa Barat",
    "areaManager": "Indah Sari Safitry",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Edi Sukarno",
    "storeCode": "0541",
    "storeName": "REST AREA KM 19 B",
    "originalStoreName": "REST AREA KM 19 B",
    "address": "Tol Jakarta - Cikampek Km 19 B, Jl. Wareng Lambangsari, Jawa Barat",
    "areaManager": "Rheza Fakhrian Sampurno",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Edi Sukarno",
    "storeCode": "0101",
    "storeName": "ADM ASSEMBLY PLANT 5 KARAWANG",
    "originalStoreName": "ADM ASSEMBLY PLANT 5 KARAWANG",
    "address": "Kawasan Industri Suryacipta Karawang, Jl. Surya Pratama Blok I Kav.50 AB, Karawang Timur 41361, Jawa Barat",
    "areaManager": "Rahmat Widodo",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Edi Sukarno",
    "storeCode": "0030",
    "storeName": "PURI TELUK JAMBE 1 KARAWANG",
    "originalStoreName": "PURI TELUK JAMBE 1 KARAWANG",
    "address": "Perumahan Bumi Teluk Jambe, Blok I - 46 / 46 Teluk Jambe Timur , Karawang",
    "areaManager": "Nuryaman",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Edi Sukarno",
    "storeCode": "0192",
    "storeName": "PURI TELUK JAMBE 2 KARAWANG",
    "originalStoreName": "PURI TELUK JAMBE 2 KARAWANG",
    "address": "Perum Peruri Blok B1 No. 53, RT 008 RW 006 Desa Sirnabaya, Kec. Teluk Jambe Timur, Teluk Jambe Timur Karawang 41361",
    "areaManager": "Nuryaman",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Edi Sukarno",
    "storeCode": "0194",
    "storeName": "AHM PLANT 5 CIKARANG",
    "originalStoreName": "AHM PLANT 5 CIKARANG",
    "address": "Kawasan Industri Indotaisei Sektor 2 Blok A1-A2-B-C. Kota Bukit Indah - Kalihurip, Cikampek - Karawang 41374",
    "areaManager": "Rani Citra Dewi",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Edi Sukarno",
    "storeCode": "0242",
    "storeName": "AHM PLANT 4 CIKARANG",
    "originalStoreName": "AHM PLANT 4 CIKARANG",
    "address": "Kawasan Industri Indotaise sektor 2 Blok A1, A2 & C, Jl. Bukit Indah Raya, Kalihurip, Kec. Cikampek, Karawang, Jawa Barat 41373",
    "areaManager": "Rani Citra Dewi",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Edi Sukarno",
    "storeCode": "0250",
    "storeName": "AHM PART CENTER CIKARANG",
    "originalStoreName": "AHM PART CENTER CIKARANG",
    "address": "Kamojing, Kec. Cikampek, Kab. Karawang,  Kawasan Industri Bukit Indah City, Karawang, 41373, Karawang.",
    "areaManager": "Rani Citra Dewi",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Edi Sukarno",
    "storeCode": "0341",
    "storeName": "TOYOTA PLANT 2 KARAWANG",
    "originalStoreName": "TOYOTA PLANT 2 KARAWANG",
    "address": "Jalan permata Raya Lot DD-1, Kawasan Industri KIIC (Tol Jakarta-Cikampek KM47) Karawang, Jawa Barat 41361",
    "areaManager": "Nuryaman",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Edi Sukarno",
    "storeCode": "0494",
    "storeName": "ADM KAP 2 KARAWANG",
    "originalStoreName": "ADM KAP 2 KARAWANG",
    "address": "Jl. Surya Pratama, Kutanegara Kec. Ciampel, Karawang, Jawa Barat",
    "areaManager": "Rahmat Widodo",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Edi Sukarno",
    "storeCode": "0296",
    "storeName": "BALAI PUSTAKA (PULOGADUNG)",
    "originalStoreName": "BALAI PUSTAKA (PULOGADUNG)",
    "address": "Jl. Balai Pustaka Timur No.2 RT.1/RW.10, Rawamangun, Kec. Pulo Gadung, Jakarta Timur 13220",
    "areaManager": "Reza Fitriadi",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Edi Sukarno",
    "storeCode": "0513",
    "storeName": "UTAN KAYU RAYA",
    "originalStoreName": "UTAN KAYU RAYA",
    "address": "Jl. Utan Kayu Raya No.77, Kel. Utan Kayu Utara Kec. Matraman,  Jakarta Timur, Jakarta",
    "areaManager": "Reza Fitriadi",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Edi Sukarno",
    "storeCode": "0372",
    "storeName": "KAYU JATI",
    "originalStoreName": "KAYU JATI",
    "address": "Jl. Kayu Jati No.1 Blok B Kav.41 RT 001 RW 004 Rawa Mangun, Pulo Gadung, Jakarta Timur",
    "areaManager": "Reza Fitriadi",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Edi Sukarno",
    "storeCode": "0226",
    "storeName": "NERINE GREEN PRAMUKA (CEMPAKA",
    "originalStoreName": "NERINE GREEN PRAMUKA (CEMPAKA",
    "address": "Ruko Tower Nerine Green Pramuka City, No.12, Jl. Jendral Ahmad Yani Kav. 49, Lantai Dasar dan Lantai 1, Cempaka Putih, 10570, Jakarta Pusat",
    "areaManager": "Reza Fitriadi",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Edi Sukarno",
    "storeCode": "0430",
    "storeName": "MATRAMAN RAYA",
    "originalStoreName": "MATRAMAN RAYA",
    "address": "Jl. Matraman Raya No.28, RT.2/RW.1 Kb. Manggis Kec.Matraman Jakarta Timur",
    "areaManager": "Taufiq Qurohman",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Edi Sukarno",
    "storeCode": "0064",
    "storeName": "MENTENG SQUARE APARTEMEN (SENE",
    "originalStoreName": "MENTENG SQUARE APARTEMEN (SENE",
    "address": "Jalan Matraman No.14 Senen Kota Jakarta Pusat Daerah Khusus Ibukota 10430",
    "areaManager": "Taufiq Qurohman",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Edi Sukarno",
    "storeCode": "0084",
    "storeName": "HOTEL FORMULE 1 CIKINI",
    "originalStoreName": "HOTEL FORMULE 1 CIKINI",
    "address": "Jl.Cikini Raya No.75 , Jak-Pus",
    "areaManager": "Taufiq Qurohman",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Edi Sukarno",
    "storeCode": "0429",
    "storeName": "RADEN SALEH RAYA",
    "originalStoreName": "RADEN SALEH RAYA",
    "address": "Jl. Raden Saleh Raya No.23 RT.3/RW.3, Cikini RT.3/RW.3, Cikini, Kec. Menteng Jakarta Pusat",
    "areaManager": "Taufiq Qurohman",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Edi Sukarno",
    "storeCode": "0452",
    "storeName": "CIKINI RAYA",
    "originalStoreName": "CIKINI RAYA",
    "address": "Jl. Pegangsaan Timur No.RT.9, RT.9/RW.4, Cikini, Menteng, Kota Jakarta Pusat, Jakarta",
    "areaManager": "Taufiq Qurohman",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Edi Sukarno",
    "storeCode": "0148",
    "storeName": "MULTIVISION TOWER (KUNINGAN)",
    "originalStoreName": "MULTIVISION TOWER (KUNINGAN)",
    "address": "Jl. Kuningan Mulia Lot 9B Lantai Basement 1, Setiabudi Jakarta Selatan 12980",
    "areaManager": "Doni Ris Rinandar",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Edi Sukarno",
    "storeCode": "0038",
    "storeName": "18TH RESIDENCE (KUNINGAN)",
    "originalStoreName": "18TH RESIDENCE (KUNINGAN)",
    "address": "Jl. Taman Rasuna Tim., Rt.16/Rw.1, Menteng Atas, Kecamatan Setiabudi, Kota Jakarta Selatan, Daerah Khusus Ibukota Jakarta 12960",
    "areaManager": "Doni Ris Rinandar",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Edi Sukarno",
    "storeCode": "0045",
    "storeName": "TAMAN RASUNA (KUNINGAN)",
    "originalStoreName": "TAMAN RASUNA (KUNINGAN)",
    "address": "Jl. Taman Rasuna, Komplek Rasuna Epicentrum Tower 11 Lantai 4, Kuningan, Jakarta Selatan.",
    "areaManager": "Doni Ris Rinandar",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Edi Sukarno",
    "storeCode": "0338",
    "storeName": "SALEMBA TENGAH",
    "originalStoreName": "SALEMBA TENGAH",
    "address": "Jl. Salemba Tengah No. 17, Kel. Paseban, Kec. Senen, Jakarta Pusat 10440",
    "areaManager": "Taufiq Qurohman",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Edi Sukarno",
    "storeCode": "0178",
    "storeName": "RS CAROLUS SALEMBA",
    "originalStoreName": "RS CAROLUS SALEMBA",
    "address": "Rumah Sakit Saint Carolus Jl. Salemba Raya No. 41, Lantai Dasar Samping IGD Senen Jakarta Pusat 10440",
    "areaManager": "Taufiq Qurohman",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Edi Sukarno",
    "storeCode": "0354",
    "storeName": "PERCETAKAN NEGARA",
    "originalStoreName": "PERCETAKAN NEGARA",
    "address": "Jl. Percetakan Negara No.78 RT 001/003 Kel. Rawasari, Kec. Cempaka Putih, Jakarta Pusat",
    "areaManager": "Taufiq Qurohman",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Edi Sukarno",
    "storeCode": "0170",
    "storeName": "FRASER PLACE (SETIABUDI)",
    "originalStoreName": "FRASER PLACE (SETIABUDI)",
    "address": "Jl. Setiabudi Selatan Raya No. 2, Unit Basement 1 RT 018 / RW 02, Setiabudi Jakarta Selatan 12920",
    "areaManager": "Doni Ris Rinandar",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Fajar Saputra",
    "storeCode": "0484",
    "storeName": "CIOMAS",
    "originalStoreName": "CIOMAS",
    "address": "Jl. Aria Surialaga, RT.02/RW.02, Pasirkuda Kec. Bogor Bar., Kota Bogor Jawa Barat",
    "areaManager": "Yudi Lesmana",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Fajar Saputra",
    "storeCode": "0505",
    "storeName": "PANDU RAYA",
    "originalStoreName": "PANDU RAYA",
    "address": "Jl. Pandu Raya No.113, RT.02/RW.16 Tegal Gundil,  Bogor Utara - Jawa Barat",
    "areaManager": "Yudi Lesmana",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Fajar Saputra",
    "storeCode": "0543",
    "storeName": "TAJUR RAYA",
    "originalStoreName": "TAJUR RAYA",
    "address": "Jl. Raya Tajur No.34, RT.04/RW.01, Pakuan, Kec. Bogor Selatan, Kota Bogor, Jawa Barat, 16134",
    "areaManager": "Yudi Lesmana",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Fajar Saputra",
    "storeCode": "0548",
    "storeName": "DRAMAGA",
    "originalStoreName": "DRAMAGA",
    "address": "Jl. Raya Dramaga KM. 07, RT.02/RW.01,Margajaya, Kec. Bogor Barat, Kota Bogor",
    "areaManager": "Yudi Lesmana",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Fajar Saputra",
    "storeCode": "0446",
    "storeName": "PAKANSARI CIBINONG",
    "originalStoreName": "PAKANSARI CIBINONG",
    "address": "Jl. Kol. Edy Yoso Martadipura RT 01 RW 05 Pakansari, Cibinong Pakansari, Cibinong, Bogor Jawa Barat",
    "areaManager": "Yudi Lesmana",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Fajar Saputra",
    "storeCode": "0448",
    "storeName": "CIBINONG",
    "originalStoreName": "CIBINONG",
    "address": "Jl. Raya Jakarta-Bogor No.1 KM42, Pabuaran Cibinong, Bogor Jawa Barat",
    "areaManager": "Yudi Lesmana",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Fajar Saputra",
    "storeCode": "0288",
    "storeName": "PADJAJARAN BOGOR",
    "originalStoreName": "PADJAJARAN BOGOR",
    "address": "Jl. Raya Pajajaran No. 11, Kel. Babakan, Kec. Bogor Tengah, Bogor",
    "areaManager": "Yudi Lesmana",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Fajar Saputra",
    "storeCode": "0359",
    "storeName": "BOJONGSARI DEPOK",
    "originalStoreName": "BOJONGSARI DEPOK",
    "address": "Jl. Raya Parung Ciputat No.43, Kec. Bojongsari, Depok - Jawa Barat",
    "areaManager": "Eko Diyantoro",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Fajar Saputra",
    "storeCode": "0532",
    "storeName": "CITAYAM CENTER",
    "originalStoreName": "CITAYAM CENTER",
    "address": "Ruko Citayam Center No 26-29  Jl. Raya Citayam, Pondok Jaya,  Kec. Cipayung,  Kota Depok-Jawa Barat",
    "areaManager": "David Nurrahman",
    "regionalManager": "Ceacillia Rica Ekawati"
  },
  {
    "bestieName": "Fajar Saputra",
    "storeCode": "0266",
    "storeName": "POM BENSIN CIRENDEU",
    "originalStoreName": "POM BENSIN CIRENDEU",
    "address": "Jl. Raya Cirendeu No.52, Pisangan, Kec. Ciputat Tim, Kota Tangerang Selatan, Banten 15419",
    "areaManager": "Eko Diyantoro",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Fajar Saputra",
    "storeCode": "0356",
    "storeName": "CIRENDEU RAYA",
    "originalStoreName": "CIRENDEU RAYA",
    "address": "Jl. Rajawali I No. 54C & 54D RT.005/RW.05 Pisangan, Ciputat Timur, Tangerang Selatan",
    "areaManager": "Eko Diyantoro",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Fajar Saputra",
    "storeCode": "0549",
    "storeName": "SURYA KENCANA PAMULANG",
    "originalStoreName": "SURYA KENCANA PAMULANG",
    "address": "Jl. Surya Kencana, RT 006/RW 002, Pamulang Barat,Tangerang Selatan 15417, Banten",
    "areaManager": "Eko Diyantoro",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Fajar Saputra",
    "storeCode": "0274",
    "storeName": "PAMULANG",
    "originalStoreName": "PAMULANG",
    "address": "Jl Siliwangi No. 34 RT 004 /RW 002, Kelurahan Benda Baru,  Kecamatan Pamulang, Tangerang Selatan",
    "areaManager": "Eko Diyantoro",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Fajar Saputra",
    "storeCode": "0453",
    "storeName": "CINANGKA PAMULANG",
    "originalStoreName": "CINANGKA PAMULANG",
    "address": "Jl. Raya Bogor Jkt 35, Pamulang Timur, Pamulang, Tangerang Selatan, Jawa Barat",
    "areaManager": "Eko Diyantoro",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Fajar Saputra",
    "storeCode": "0400",
    "storeName": "MERUYUNG DEPOK",
    "originalStoreName": "MERUYUNG DEPOK",
    "address": "Jl. Raya Meruyung RT 02/RW 04 Limo Depok Jawa Barat",
    "areaManager": "Muhammad Fadil",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Fajar Saputra",
    "storeCode": "0466",
    "storeName": "PUSPITEK RAYA",
    "originalStoreName": "PUSPITEK RAYA",
    "address": "Jl. Raya Puspitek, Muncul, Kec. Setu Kota Tangerang Selatan",
    "areaManager": "Eko Diyantoro",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Fajar Saputra",
    "storeCode": "0209",
    "storeName": "ICON BSD",
    "originalStoreName": "ICON BSD",
    "address": "Komplek The Icon BSD Rukan Horizon Broadway Blok M5/11 Cisauk, Tangerang – Banten 15345",
    "areaManager": "Muhammad Alif",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Fajar Saputra",
    "storeCode": "0500",
    "storeName": "KENCANA LOKA",
    "originalStoreName": "KENCANA LOKA",
    "address": "Jl. Wana Kencana Blok I 5 No 26, Ciater, Kec. Serpong, Kota Tangerang Selatan, Banten, 15310",
    "areaManager": "Muhammad Alif",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Fajar Saputra",
    "storeCode": "0151",
    "storeName": "KUBIKAHOMY (BSD)",
    "originalStoreName": "KUBIKAHOMY (BSD)",
    "address": "Kawasan Edutown Kav. Dormitory Lot. B-8, Bumi Serpong Damai (BSD) Lt. GF - Unit Commercial 01-02 Pagedangan Banten Tangerang Selatan 15339",
    "areaManager": "Muhammad Alif",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Fajar Saputra",
    "storeCode": "0158",
    "storeName": "BRANZ (BSD)",
    "originalStoreName": "BRANZ (BSD)",
    "address": "Branz BSD, KSO Pembangunan Tangerang 55F Jl. Grand Boulevard Kav. 55 F BSD City Unit L1.N.17, Pagedangan Banten Tangerang 15339",
    "areaManager": "Muhammad Alif",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Fajar Saputra",
    "storeCode": "0181",
    "storeName": "GREEN PARK OFFICE (BSD)",
    "originalStoreName": "GREEN PARK OFFICE (BSD)",
    "address": "BSD Green Office Park 1 Basement 1 Jl. BSD Grand Boulevard, Cisauk Tangerang 15345",
    "areaManager": "Muhammad Alif",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Fajar Saputra",
    "storeCode": "0336",
    "storeName": "MAGGIORE SQUARE",
    "originalStoreName": "MAGGIORE SQUARE",
    "address": "Ruko Maggiore Square No. 60A & 61A, Jl. Spring Boulevard, Cihuni, Pagedangan,Tangerang, Banten",
    "areaManager": "Muhammad Alif",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Fajar Saputra",
    "storeCode": "0481",
    "storeName": "GADOG CIAWI RAYA",
    "originalStoreName": "GADOG CIAWI RAYA",
    "address": "Jl. Raya Ciawi - Cianjur RT.01/RW.02, Pandansari, Kec. Ciawi, Kabupaten Bogor, Jawa Barat, 16720",
    "areaManager": "Yudi Lesmana",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Fajar Saputra",
    "storeCode": "0511",
    "storeName": "CIBUNGBULANG RAYA",
    "originalStoreName": "CIBUNGBULANG RAYA",
    "address": "Jl. Raya Cibungbulang No.20, Cibatok 1 Kec. Cibungbulang, Bogor Jawa Barat",
    "areaManager": "Yudi Lesmana",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Fajar Saputra",
    "storeCode": "0569",
    "storeName": "H. NAWI RAYA",
    "originalStoreName": "H. NAWI RAYA",
    "address": "Jl. H. Nawi Raya No.3 RT 001/002, Gandaria Selatan Kec. Cilandak, Jakarta Selatan Jakarta",
    "areaManager": "Amir Ashari",
    "regionalManager": "Muhammad Esa Mulya Nugraha"
  },
  {
    "bestieName": "Fajar Saputra",
    "storeCode": "0401",
    "storeName": "MUCHTAR RAYA",
    "originalStoreName": "MUCHTAR RAYA",
    "address": "Jl. Raya Muchtar RT 07 RW 01 Sawangan Baru Sawangan, Depok Jawa Barat",
    "areaManager": "Diki Effendi",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Fajar Saputra",
    "storeCode": "0588",
    "storeName": "KH.M USMAN KUKUSAN",
    "originalStoreName": "KH.M USMAN KUKUSAN",
    "address": "Jl. Kukusan Raya No.88,  Kel. Kukusan, Kec. Beji, Depok",
    "areaManager": "David Nurrahman",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Fajar Saputra",
    "storeCode": "0602",
    "storeName": "PUSAKA KENCANA",
    "originalStoreName": "PUSAKA KENCANA",
    "address": "Jl. Pusaka Kencana No. 21 Blok A-8/21 Rawa Mekar Jaya, Kec. Serpong Tangerang Selatan - Banten",
    "areaManager": "Alif",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Fajar Saputra",
    "storeCode": "0610",
    "storeName": "RANCAMAYA",
    "originalStoreName": "RANCAMAYA",
    "address": "Marketing Gallery Rancamaya,Jl. Rancamaya Utama Ciawi, Kec. Bogor Selatan, Bogor Jawa Barat",
    "areaManager": "AM - Yudi",
    "regionalManager": "RM - Yohanes"
  },
  {
    "bestieName": "Fajar Saputra",
    "storeCode": "0595",
    "storeName": "TAMAN YASMIN",
    "originalStoreName": "TAMAN YASMIN",
    "address": "Jl. Ring Road Taman Yasmin, RT.05/RW.09,Curugmekar, Kec. Tanah Sereal, Bogor Jawa Barat",
    "areaManager": "Yudi Lesmana",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Fajar Saputra",
    "storeCode": "0609",
    "storeName": "SORRENTO GADING SERPONG",
    "originalStoreName": "SORRENTO GADING SERPONG",
    "address": "Ruko Sorrento No 08-09, Jl. SoekarnoCurug Sangereng, Kec. Kelapa Dua,Tangerang, Banten",
    "areaManager": "Vindia",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Fajar Saputra",
    "storeCode": "0631",
    "storeName": "KAPTEN YUSUF",
    "originalStoreName": "KAPTEN YUSUF",
    "address": "Jl. Kapten No.17, RT.02/RW.01, Cikaret Kec. Bogor Selatan, Bogor Jawa Barat",
    "areaManager": "Yudi Lesmana",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Fajar Saputra",
    "storeCode": "0634",
    "storeName": "PAHLAWAN BOGOR",
    "originalStoreName": "PAHLAWAN BOGOR",
    "address": "Jl. Pahlawan 129, RT.04/RW.07 Bondongan Kec. Bogor Selatan, Bogor Jawa Barat",
    "areaManager": "Yudi Lesmana",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Fajar Saputra",
    "storeCode": "0637",
    "storeName": "IMAM BONJOL",
    "originalStoreName": "IMAM BONJOL",
    "address": "Jl. Imam Bonjol, RT.002/RW.004, Kel. Karawaci Kec. Karawaci, Tangerang Banten",
    "areaManager": "Subhan",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Fendi Setiawan",
    "storeCode": "0217",
    "storeName": "THE CITY TOWER (THAMRIN)",
    "originalStoreName": "THE CITY TOWER (THAMRIN)",
    "address": "The City Tower ,Jl. M.H. Thamrin No.81, RT.1/RW.6 ,Lantai Basement 02 ,Menteng ,JAKARTA PUSAT",
    "areaManager": "Rahmat Nopriansyah",
    "regionalManager": "Ceacillia Rica Ekawati"
  },
  {
    "bestieName": "Fendi Setiawan",
    "storeCode": "0276",
    "storeName": "SINARMAS PLAZA (THAMRIN)",
    "originalStoreName": "SINARMAS PLAZA (THAMRIN)",
    "address": "Sinarmas Land Menara 2, Lantai LG, Jl. M.H. Thamrin No.51, Rt.9/Rw.4, Gondangdia, Kec. Menteng, Jakarta Pusat, 10350",
    "areaManager": "Rahmat Nopriansyah",
    "regionalManager": "Ceacillia Rica Ekawati"
  },
  {
    "bestieName": "Fendi Setiawan",
    "storeCode": "0384",
    "storeName": "MENARA BCA",
    "originalStoreName": "MENARA BCA",
    "address": "Jakarta Pusat 1, RT.1/RW.5, Menteng, Kec. Menteng Kota Jakarta Pusat, Daerah Khusus Ibukota Jakarta",
    "areaManager": "Lian Rush",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Fendi Setiawan",
    "storeCode": "0393",
    "storeName": "AGORA THAMRIN NINE",
    "originalStoreName": "AGORA THAMRIN NINE",
    "address": "Unit L3 i18 Jl. MH Thamrin No.10 Tanah Abang, Kota Jakarta Pusat Jakarta",
    "areaManager": "Lian Rush",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Fendi Setiawan",
    "storeCode": "0271",
    "storeName": "CHUBB SQUARE (THAMRIN)",
    "originalStoreName": "CHUBB SQUARE (THAMRIN)",
    "address": "Chubb Square Lantai B1 unit F1, Jl. MH Thamrin No. 8-9,  Jakarta Pusat.",
    "areaManager": "Lian Rush",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Fendi Setiawan",
    "storeCode": "0005",
    "storeName": "THAMRIN",
    "originalStoreName": "THAMRIN",
    "address": "Jl. Teluk Betung 1, Kebon Kacang, Tanah Abang, Jakarta Pusat, Apartemen Thamrin Residence, Ruko Blok Rtd Lg No. 17-18",
    "areaManager": "Lian Rush",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Fendi Setiawan",
    "storeCode": "0311",
    "storeName": "BENDUNGAN HILIR",
    "originalStoreName": "BENDUNGAN HILIR",
    "address": "Jl. Bendungan Hilir Raya No.25, RT. 002/RW. 001, Kel. Bendungan Hilir,  Kec. Tanah Abang, Jakarta Pusat",
    "areaManager": "Ardianto Prayogo",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Fendi Setiawan",
    "storeCode": "0545",
    "storeName": "PENJERNIHAN 1",
    "originalStoreName": "PENJERNIHAN 1",
    "address": "Jl. Penjernihan I No.27, RT.2/RW.7, Bendungan Hilir, Kecamatan Tanah Abang, Jakarta Pusat 10210",
    "areaManager": "Ardianto Prayogo",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Fendi Setiawan",
    "storeCode": "0550",
    "storeName": "BENDUNGAN HILIR 2",
    "originalStoreName": "BENDUNGAN HILIR 2",
    "address": "Jl. Bendungan Hilir Raya Blok G2 No.12, RT 014/RW 03, Bendungan Hilir, Tanah Abang, Jakarta Pusat 10210",
    "areaManager": "Ardianto Prayogo",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Fendi Setiawan",
    "storeCode": "0085",
    "storeName": "WISMA BNI 46 (SUDIRMAN)",
    "originalStoreName": "WISMA BNI 46 (SUDIRMAN)",
    "address": "Jl. Jend. Sudirman Kav. 01, Jakarta Pusat 10220",
    "areaManager": "Rosita",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Fendi Setiawan",
    "storeCode": "0458",
    "storeName": "SPBU BP MINANGKABAU",
    "originalStoreName": "SPBU BP MINANGKABAU",
    "address": "Jl. Minangkabau Barat No.40, Ps. Manggis, Kecamatan Setiabudi, Jakarta Selatan, Jakarta",
    "areaManager": "Taufiq Qurohman",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Fendi Setiawan",
    "storeCode": "0389",
    "storeName": "SETIA BUDI RAYA",
    "originalStoreName": "SETIA BUDI RAYA",
    "address": "Jl. Setia Budi Raya No.14 RT.2/RW.2, Kuningan Setia Budi, Kecamatan Setiabudi, Jakarta Selatan",
    "areaManager": "Lian Rush",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Fendi Setiawan",
    "storeCode": "0273",
    "storeName": "SETIABUDI",
    "originalStoreName": "SETIABUDI",
    "address": "Jl. Setiabudi II No. 1, RT.001 RW. 006, Kelurahan Setiabudi, Kecamatan Setiabudi, Jakarta Selatan",
    "areaManager": "Lian Rush",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Fendi Setiawan",
    "storeCode": "0334",
    "storeName": "MAYAPADA 1",
    "originalStoreName": "MAYAPADA 1",
    "address": "Mayapada Tower 1, Area Foodcourt B1, Jl. Jendral Sudirman Kav.28,  Kel.Karet, Kec.Setiabudi, Jakarta Selatan 12920",
    "areaManager": "Rosita",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Fendi Setiawan",
    "storeCode": "0039",
    "storeName": "WISMA KEIAI (SUDIRMAN)",
    "originalStoreName": "WISMA KEIAI (SUDIRMAN)",
    "address": "Jl. Jend. Sudirman No.3-4,Karet Tengsin, Tanah Abang, Jakarta Pusat 10220",
    "areaManager": "Rosita",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Fendi Setiawan",
    "storeCode": "0174",
    "storeName": "FMI SUDIRMAN 7.8",
    "originalStoreName": "FMI SUDIRMAN 7.8",
    "address": "Sudirman 78, Lantai Ground Floor, Unit Retail 01  Jl. Jenderal Sudirman Kav. 7-8, RT.9/RW.11, Karet Tengsin, Kecamatan Tanah Abang Jakarta Pusat 10220",
    "areaManager": "Rosita",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Fendi Setiawan",
    "storeCode": "0188",
    "storeName": "SAHID SUDIRMAN APARTEMEN",
    "originalStoreName": "SAHID SUDIRMAN APARTEMEN",
    "address": "Sahid Sudirman Residence Jl. Jendral Sudirman No. 86, Unit Retail LG-07/OFF, Tanah Abang Jakarta Pusat 10220",
    "areaManager": "Rosita",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Fendi Setiawan",
    "storeCode": "0298",
    "storeName": "WISMA NUGRA SANTANA",
    "originalStoreName": "WISMA NUGRA SANTANA",
    "address": "Wisma Nugra Santana, Lobby area, Jl.  Jendral Sudirman Kav. 7-8, Jakarta Pusat.",
    "areaManager": "Rosita",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Fendi Setiawan",
    "storeCode": "0123",
    "storeName": "MSIG TOWER (SUDIRMAN)",
    "originalStoreName": "MSIG TOWER (SUDIRMAN)",
    "address": "Sinarmas MSIG Tower Jl. Jend Sudirman Kav 21 unit 6, Lower Ground Floor Jak Sel 12920",
    "areaManager": "Lian Rush",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Fendi Setiawan",
    "storeCode": "0146",
    "storeName": "MENARA BNI (PEJOMPONGAN)",
    "originalStoreName": "MENARA BNI (PEJOMPONGAN)",
    "address": "Menara BNI Pejompongan Jl. Pejompongan Raya No. 24 Lantai Basement 1 Tanah Abang, Jakarta Pusat 1021",
    "areaManager": "Abdul Khair",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Fendi Setiawan",
    "storeCode": "0507",
    "storeName": "KEBON KACANG",
    "originalStoreName": "KEBON KACANG",
    "address": "Jl. Kebon Kacang No.9A-B RT 005 RW 004 Kebon Kacang, Tanah Abang, Jakarta Pusat",
    "areaManager": "Lian Rush",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Fendi Setiawan",
    "storeCode": "0330",
    "storeName": "KOMANDO RAYA - MCC",
    "originalStoreName": "KOMANDO RAYA - MCC",
    "address": "Jl. Komando Raya No. 43, RT.012/001, Kel. Kuningan, Kec. Setiabudi, Jakarta Selatan 12920",
    "areaManager": "Rosita",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Fendi Setiawan",
    "storeCode": "0066",
    "storeName": "AYANA MIDPLAZA (SUDIRMAN)",
    "originalStoreName": "AYANA MIDPLAZA (SUDIRMAN)",
    "address": "Jalan Jendral Sudirman K 10-11 Hotel Intercontinental Mid Plaza",
    "areaManager": "Rosita",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Fendi Setiawan",
    "storeCode": "0058",
    "storeName": "WTC 2 (SUDIRMAN)",
    "originalStoreName": "WTC 2 (SUDIRMAN)",
    "address": "Jl.Jendral Sudirman Kav.29-31 , Jakarta Pusat 12920",
    "areaManager": "Rosita",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Fendi Setiawan",
    "storeCode": "0124",
    "storeName": "IFC 2 (SUDIRMAN)",
    "originalStoreName": "IFC 2 (SUDIRMAN)",
    "address": "International Financial Tower Center-Jakarta Tower 2,unit P9 (09-06) Jl. Jend Sudirman Kav 22-23 jak sel 12920",
    "areaManager": "Rosita",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Fendi Setiawan",
    "storeCode": "0319",
    "storeName": "PLAZA SENTRAL (SETIABUDI)",
    "originalStoreName": "PLAZA SENTRAL (SETIABUDI)",
    "address": "Plaza Sentral, Gd. Annex LT P1 & P2, Jl. Jendral Sudirman No. 47, Jakarta Selatan",
    "areaManager": "Ahid",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Fiqri Amatul Firdaus",
    "storeCode": "0121",
    "storeName": "ADM PART CENTER CIBITUNG",
    "originalStoreName": "ADM PART CENTER CIBITUNG",
    "address": "Jl. Selayar Blok A-6 Kawasan Industri MM Kelurahan Mekar Wangi Kecamatan Cikarang Cibitung Bekasi 17529",
    "areaManager": "Rahmat Widodo",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Fiqri Amatul Firdaus",
    "storeCode": "0199",
    "storeName": "AHM PLANT 3 CIBITUNG",
    "originalStoreName": "AHM PLANT 3 CIBITUNG",
    "address": "Jl. Kalimantan No.2 Kel. Danau Indah Kec. Cikarang Barat Bekasi - Jawa Barat 17530",
    "areaManager": "Rani Citra Dewi",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Fiqri Amatul Firdaus",
    "storeCode": "0241",
    "storeName": "AHM PLANT 3A CIBITUNG",
    "originalStoreName": "AHM PLANT 3A CIBITUNG",
    "address": "Kawasan Industri MM2100 Jl. Raya Kalimantan Blok AA-1, Cikarang Barat, 17530, Bekasi",
    "areaManager": "Rani Citra Dewi",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Fiqri Amatul Firdaus",
    "storeCode": "0450",
    "storeName": "KRANGGAN RAYA",
    "originalStoreName": "KRANGGAN RAYA",
    "address": "Jl. Kranggan Raya, RT.003/RW.008, Jatiraden, Kec. Jatisampurna, Bekasi Jawa Barat",
    "areaManager": "M Rizki Dharma Subagja",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Fiqri Amatul Firdaus",
    "storeCode": "0478",
    "storeName": "HANKAM RAYA",
    "originalStoreName": "HANKAM RAYA",
    "address": "Jl. Hankam Raya No.180, Jatirahayu Kec. Pd Melati, Bekasi Jawa Barat",
    "areaManager": "M Rizki Dharma Subagja",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Fiqri Amatul Firdaus",
    "storeCode": "0522",
    "storeName": "HANKAM RAYA 2",
    "originalStoreName": "HANKAM RAYA 2",
    "address": "Jl. Raya Hankam, RT.002/RW.005,  Jatimelati, Kec. Pondok Melati, Bekasi - Jawa Barat",
    "areaManager": "M Rizki Dharma Subagja",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Fiqri Amatul Firdaus",
    "storeCode": "0414",
    "storeName": "METLAND TRANSYOGI CILEUNGSI",
    "originalStoreName": "METLAND TRANSYOGI CILEUNGSI",
    "address": "Ruko Ebony Jl. Metland Transyogi No.3A Cileungsi kidul, cileungsi, bogor Jawa Barat",
    "areaManager": "M Rizki Dharma Subagja",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Fiqri Amatul Firdaus",
    "storeCode": "0520",
    "storeName": "KOTA WISATA 2",
    "originalStoreName": "KOTA WISATA 2",
    "address": "Jl. Raya Kota Wisata, Cluster Virginia L6 No.3 Ciangsana, Kec. Gn. Putri, Bogor Jawa Barat",
    "areaManager": "M Rizki Dharma Subagja",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Fiqri Amatul Firdaus",
    "storeCode": "0358",
    "storeName": "KOTA WISATA",
    "originalStoreName": "KOTA WISATA",
    "address": "Jl. Raya Kota Wisata, Ruko Madison Blok SHC 3 No. 5, Kota Wisata Cibubur,Kec. Gunung Putri, Kab. Bogor,",
    "areaManager": "M Rizki Dharma Subagja",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Fiqri Amatul Firdaus",
    "storeCode": "0093",
    "storeName": "TELKOM LANDMARK (GATOT SUBROTO",
    "originalStoreName": "TELKOM LANDMARK (GATOT SUBROTO",
    "address": "Telkom Landmark Tower Lt. 8 Unit R 5-6 Jl. Jenderal Gatot Subroto Kav.52 JAkarta 12710",
    "areaManager": "Amir",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Fiqri Amatul Firdaus",
    "storeCode": "0193",
    "storeName": "MENARA JAMSOSTEK (GATOT SUBROT",
    "originalStoreName": "MENARA JAMSOSTEK (GATOT SUBROTO)",
    "address": "#N/A",
    "areaManager": "#N/A",
    "regionalManager": "#N/A"
  },
  {
    "bestieName": "Fiqri Amatul Firdaus",
    "storeCode": "0508",
    "storeName": "CIPAYUNG RAYA",
    "originalStoreName": "CIPAYUNG RAYA",
    "address": "Jl. Cipayung Raya Kav. Blok 1, RT 005/RW 008 Cipayung, Jakarta Timur",
    "areaManager": "Reinaldi",
    "regionalManager": "Ceacillia Rica Ekawati"
  },
  {
    "bestieName": "Fiqri Amatul Firdaus",
    "storeCode": "0527",
    "storeName": "CONDET 2",
    "originalStoreName": "CONDET 2",
    "address": "Jl. Raya Condet No.88D, RT.3/RW.4 Balekambang, Kec. Kramat jati,  Jakarta Timur",
    "areaManager": "Ayu Roma Tiur",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Fiqri Amatul Firdaus",
    "storeCode": "0318",
    "storeName": "CONDET",
    "originalStoreName": "CONDET",
    "address": "Jl.  Raya Condet,  RT. 005, RW. 03, Kelurahan Balekambang, Kecamatan Krama tjati, Jakarta Timur",
    "areaManager": "Ayu Roma Tiur",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Fiqri Amatul Firdaus",
    "storeCode": "0547",
    "storeName": "INPRES RAYA",
    "originalStoreName": "INPRES RAYA",
    "address": "Jl. Raya Inpres RT.3/RW.3, Kp. Tengah Kec. Kramat jati, Kota Jakarta Timur",
    "areaManager": "Ayu Roma Tiur",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Fiqri Amatul Firdaus",
    "storeCode": "0116",
    "storeName": "JASA MARGA CAWANG",
    "originalStoreName": "JASA MARGA CAWANG",
    "address": "Koperasi Jasa Marga Bakti Kantor Pusat  Jl, Duku VI Rt 008/ Rw 02 Kelurahan Duku Kecamatan Kramat Jati  Jakarta Timur",
    "areaManager": "Ayu Roma Tiur",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Fiqri Amatul Firdaus",
    "storeCode": "0379",
    "storeName": "PINANG RANTI",
    "originalStoreName": "PINANG RANTI",
    "address": "Jl.Raya Pondok Gede Pinang Ranti Kec. Makassar Jakarta timur",
    "areaManager": "Reinaldi",
    "regionalManager": "Ceacillia Rica Ekawati"
  },
  {
    "bestieName": "Fiqri Amatul Firdaus",
    "storeCode": "0528",
    "storeName": "RAYA TENGAH",
    "originalStoreName": "RAYA TENGAH",
    "address": "Jl. Raya Tengah No.26, RT.5/RW.12, Gedong , Kec. Ps. Rebo, Jakarta Timur Jakarta",
    "areaManager": "Ayu Roma Tiur",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Fiqri Amatul Firdaus",
    "storeCode": "0465",
    "storeName": "AKSES UI KELAPA DUA",
    "originalStoreName": "AKSES UI KELAPA DUA",
    "address": "Jl. Akses UI No.6, RW.1, Tugu, Kec. Cimanggis Kota Depok",
    "areaManager": "David Nurrahman",
    "regionalManager": "Ceacillia Rica Ekawati"
  },
  {
    "bestieName": "Fiqri Amatul Firdaus",
    "storeCode": "0347",
    "storeName": "RS UNIVERSITAS INDONESIA",
    "originalStoreName": "RS UNIVERSITAS INDONESIA",
    "address": "RS Universitas Indonesia, Jl. Prof. DR. Bahder Djohan, Pondok Cina, Beji, Depok 16424, Jawa Barat",
    "areaManager": "David Nurrahman",
    "regionalManager": "Ceacillia Rica Ekawati"
  },
  {
    "bestieName": "Fiqri Amatul Firdaus",
    "storeCode": "",
    "storeName": "PGC CILILITAN",
    "originalStoreName": "PGC CILILITAN",
    "address": "Pusat Grosir Cililitan, JL. Dewi Sartika RT.001/RW.013, Cililitan, Kramat Jati, Jakarta Timur 13640",
    "areaManager": "Reinaldi",
    "regionalManager": "Ceacillia Rica Ekawati"
  },
  {
    "bestieName": "Fiqri Amatul Firdaus",
    "storeCode": "0518",
    "storeName": "DEWI SARTIKA",
    "originalStoreName": "DEWI SARTIKA",
    "address": "Jl. Dewi Sartika No.44 A RT.9/RW.4 Cawang, Kec. Kramat jati, Kota Jakarta Timur Jakarta",
    "areaManager": "Ikhwan Nurfalah",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Fiqri Amatul Firdaus",
    "storeCode": "0423",
    "storeName": "OTISTA RAYA",
    "originalStoreName": "OTISTA RAYA",
    "address": "Jl. Otista Raya No.11 40C RT.11/RW.12, Bidara Cina Jatinegara  Jakarta Timur",
    "areaManager": "Ikhwan Nurfalah",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Fiqri Amatul Firdaus",
    "storeCode": "0139",
    "storeName": "SIGNATURE PARK (MT HARYONO)",
    "originalStoreName": "SIGNATURE PARK (MT HARYONO)",
    "address": "Jl. Letjen M.T. Haryono No.Kav.20, RT.4/RW.1, Cawang, Kramatjati, Kota Jakarta Timur, Daerah Khusus Ibukota Jakarta 13630",
    "areaManager": "Reinaldi",
    "regionalManager": "Ceacillia Rica Ekawati"
  },
  {
    "bestieName": "Fiqri Amatul Firdaus",
    "storeCode": "0300",
    "storeName": "PONDOK GEDE",
    "originalStoreName": "PONDOK GEDE",
    "address": "Jl. Jatiwaringin No. 49, RT 001 RW 13, Kel. Jatiwaringin, Kec. Pondok Gede, Kota Bekasi",
    "areaManager": "Reinaldi",
    "regionalManager": "Ceacillia Rica Ekawati"
  },
  {
    "bestieName": "Fiqri Amatul Firdaus",
    "storeCode": "0138",
    "storeName": "SMESCO (GATOT SUBROTO)",
    "originalStoreName": "SMESCO (GATOT SUBROTO)",
    "address": "Jl. Gatot Subroto No.kav. 94, RT.11/RW.3 Pancoran, Kota Jakarta Selatan Daerah Khusus Ibukota Jakarta 12780",
    "areaManager": "Amir",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Fiqri Amatul Firdaus",
    "storeCode": "0083",
    "storeName": "WISMA MULIA (GATOT SUBROTO)",
    "originalStoreName": "WISMA MULIA (GATOT SUBROTO)",
    "address": "Jl. Jend. Gatot Subroto No.42, Kuningan Bar., Mampang Prpt., Kota Jakarta Selatan, Daerah Khusus Ibukota Jakarta 12710",
    "areaManager": "Amir",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Fiqri Amatul Firdaus",
    "storeCode": "0563",
    "storeName": "KESEHATAN (TIMUR)",
    "originalStoreName": "KESEHATAN (TIMUR)",
    "address": "Jl. Kesehatan No 17-17B RT 04/RW 07, Kel.Gedong, Kec Pasar Rebo, Jakarta Timur",
    "areaManager": "Diki Effendi",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Fiqri Amatul Firdaus",
    "storeCode": "0605",
    "storeName": "PKP RAYA CIRACAS",
    "originalStoreName": "PKP RAYA CIRACAS",
    "address": "Jl. Raya Pkp No.9, RT.8/RW.8, Klp. Dua Wetan Kec. Ciracas, Jakarta Timur",
    "areaManager": "Reinaldi",
    "regionalManager": "Ceacillia Rica Ekawati"
  },
  {
    "bestieName": "Fiqri Amatul Firdaus",
    "storeCode": "0608",
    "storeName": "OTISTA RAYA 2",
    "originalStoreName": "OTISTA RAYA 2",
    "address": "Jl. Otista Raya No. 60A RT 003 RW 015bidara Cina, Kec. Jatinegara,Jakarta Timur",
    "areaManager": "Ikhwan",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Fiqri Amatul Firdaus",
    "storeCode": "0621",
    "storeName": "KALISARI",
    "originalStoreName": "KALISARI",
    "address": "Jl. Kalisari No.23 RT 011/RW 002,Kalisari Kec. Pasar Rebo,Jakarta Timur",
    "areaManager": "Reinaldi",
    "regionalManager": "Yosua"
  },
  {
    "bestieName": "Fiqri Amatul Firdaus",
    "storeCode": "0639",
    "storeName": "H. BAPING LABSCHOOL",
    "originalStoreName": "H. BAPING LABSCHOOL",
    "address": "Jl. H. Baping No.34, RT.12/RW.4, Ciracas Kec. Ciracas, Jakarta Timur Jakarta",
    "areaManager": "Reinaldi",
    "regionalManager": "Yosua"
  },
  {
    "bestieName": "Fiqri Amatul Firdaus",
    "storeCode": "0624",
    "storeName": "CIMANGGIS",
    "originalStoreName": "CIMANGGIS",
    "address": "Jl. Raya Jakarta-Bogor KM 31 No 8C-8DCisalak, Kec. Sukmajaya,Depok Jawa Barat",
    "areaManager": "David Nurrahman",
    "regionalManager": "Ceacillia Rica Ekawati"
  },
  {
    "bestieName": "Fiqri Amatul Firdaus",
    "storeCode": "0603",
    "storeName": "LAPANGAN TEMBAK",
    "originalStoreName": "LAPANGAN TEMBAK",
    "address": "Jl. Raya Lapangan Tembak RT 03/RW 02 Blok E/2-E/3 Kel. Cibubur, Kec. Ciracas,Jakarta Timur",
    "areaManager": "Reinaldi",
    "regionalManager": "Yosua"
  },
  {
    "bestieName": "Fiqri Amatul Firdaus",
    "storeCode": "0619",
    "storeName": "GONGSENG RAYA",
    "originalStoreName": "GONGSENG RAYA",
    "address": "Jl. Gongseng Raya No 6, RT.8/RW.9, BaruKec. Pasar Rebo, Jakarta TimurJakarta",
    "areaManager": "Diki Effendi",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Fiqri Amatul Firdaus",
    "storeCode": "0643",
    "storeName": "TB SIMATUPANG",
    "originalStoreName": "TB SIMATUPANG",
    "address": "Jl. TB Simatupang No.22, RT.09/RW.3, Rambutan Kec. Ciracas, Jakarta Timur Jakarta",
    "areaManager": "Diki Effendi",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Karlina Endah Puji Astuti",
    "storeCode": "0438",
    "storeName": "SAWANGAN RAYA",
    "originalStoreName": "SAWANGAN RAYA",
    "address": "Jl. Raya Sawangan No.11, Rangkapan Jaya Kec. Pancoran Mas, Kota Depok Jawa Barat",
    "areaManager": "Muhammad Fadil",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Karlina Endah Puji Astuti",
    "storeCode": "0477",
    "storeName": "KARTINI DEPOK",
    "originalStoreName": "KARTINI DEPOK",
    "address": "Jl. Kartini, Depok Kec. Pancoran Mas, Kota Depok Jawa Barat",
    "areaManager": "David Nurrahman",
    "regionalManager": "Ceacillia Rica Ekawati"
  },
  {
    "bestieName": "Karlina Endah Puji Astuti",
    "storeCode": "0506",
    "storeName": "GRAND DEPOK CITY 1",
    "originalStoreName": "GRAND DEPOK CITY 1",
    "address": "Cluster Verbena, Pertokoan Blok G No.9-10 Tirtajaya, Sukmajaya, Depok Jawa Barat",
    "areaManager": "David Nurrahman",
    "regionalManager": "Ceacillia Rica Ekawati"
  },
  {
    "bestieName": "Karlina Endah Puji Astuti",
    "storeCode": "0003",
    "storeName": "PEJATEN",
    "originalStoreName": "PEJATEN",
    "address": "Jl. Pejaten Raya No.45A Pejaten Barat Jakarta Selatan Kel. Pejaten Barat, Kec. Pasar Minggu, Jakarta Selatan",
    "areaManager": "Diki Effendi",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Karlina Endah Puji Astuti",
    "storeCode": "0108",
    "storeName": "CILANDAK KKO",
    "originalStoreName": "CILANDAK KKO",
    "address": "Rest Area SPBU Cilandak 34-12507 Jalan Raya Cilandak KKO Pasar Minggu Jakarta Selatan",
    "areaManager": "Amir",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Karlina Endah Puji Astuti",
    "storeCode": "0013",
    "storeName": "CIPETE",
    "originalStoreName": "CIPETE",
    "address": "Jl. Cipete V No.1 Rt. 02 Rw.04 Kel. Cipete Selatan   Kec. Cilandak   Jakarta  Selatan",
    "areaManager": "Eko Diyantoro",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Karlina Endah Puji Astuti",
    "storeCode": "0119",
    "storeName": "ALAMANDA TOWER (TB SIMATUPANG)",
    "originalStoreName": "ALAMANDA TOWER (TB SIMATUPANG)",
    "address": "Alamanda Tower Lt.Mezzanine Unit F Cilandak Barat Jakarta Selatan",
    "areaManager": "Amir Ashari",
    "regionalManager": "Muhammad Esa Mulya Nugraha"
  },
  {
    "bestieName": "Karlina Endah Puji Astuti",
    "storeCode": "0470",
    "storeName": "KYAI MAJA",
    "originalStoreName": "KYAI MAJA",
    "address": "Jl. Kyai Maja No.35, RT.12/RW.2, Gunung, Kec. Kby. Baru, Kota Jakarta Selatan, Jakarta",
    "areaManager": "Satrio Handoyo",
    "regionalManager": "Sariyo, SS"
  },
  {
    "bestieName": "Karlina Endah Puji Astuti",
    "storeCode": "0043",
    "storeName": "ASTON RASUNA (KUNINGAN)",
    "originalStoreName": "ASTON RASUNA (KUNINGAN)",
    "address": "Aston Rasuna, Komplek Apartemen Taman Rasuna Tower 3/A, Jl. H. R. Rasuna Said, Setiabudi, Jakarta Pusat, Special Capital Region Of Jakarta 12960",
    "areaManager": "Satrio Handoyo",
    "regionalManager": "Sariyo, SS"
  },
  {
    "bestieName": "Karlina Endah Puji Astuti",
    "storeCode": "0331",
    "storeName": "THE MANSION KEMAYORAN",
    "originalStoreName": "THE MANSION KEMAYORAN",
    "address": "Apartemen The Mansion, Dukuh Golf Kemayoran - Tower Jasmine, unit JMN-06A Jl Trembesi Blok D 4, Bandar Baru, Kec. Kemayoran, Jakarta Utara 14410",
    "areaManager": "Satrio Handoyo",
    "regionalManager": "Sariyo, SS"
  },
  {
    "bestieName": "Karlina Endah Puji Astuti",
    "storeCode": "0498",
    "storeName": "PROKLAMASI RAYA",
    "originalStoreName": "PROKLAMASI RAYA",
    "address": "Jl. Proklamasi Ruko Blok D NO.11-13, Abadijaya Kec. Sukmajaya, Kota Depok - Jawa Barat",
    "areaManager": "Diki Effendi",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Karlina Endah Puji Astuti",
    "storeCode": "0510",
    "storeName": "NUSANTARA RAYA DEPOK",
    "originalStoreName": "NUSANTARA RAYA DEPOK",
    "address": "Jl. Nusantara Raya No.154, RT 004/RW 005 Kec. Beji, Depok, Jawa Barat",
    "areaManager": "David Nurrahman",
    "regionalManager": "Ceacillia Rica Ekawati"
  },
  {
    "bestieName": "Karlina Endah Puji Astuti",
    "storeCode": "0040",
    "storeName": "SUDIRMAN PARK 1",
    "originalStoreName": "SUDIRMAN PARK 1",
    "address": "Jl. Kh. Mas Mansyur Kav. 35, Karet Tengsin, Tanah Abang, Kota Jakarta Pusat, Daerah Khusus Ibukota Jakarta 10220",
    "areaManager": "Satrio Handoyo",
    "regionalManager": "Sariyo, SS"
  },
  {
    "bestieName": "Karlina Endah Puji Astuti",
    "storeCode": "0143",
    "storeName": "PURI MANSION (PURI INDAH)",
    "originalStoreName": "PURI MANSION (PURI INDAH)",
    "address": "Jl. Lingkar Luar, Tower Crystal Lantai Ground Floor, RT 002 RW 001 Kembangan, Jakarta Barat 11610",
    "areaManager": "Satrio Handoyo",
    "regionalManager": "Sariyo, SS"
  },
  {
    "bestieName": "Karlina Endah Puji Astuti",
    "storeCode": "0049",
    "storeName": "SEASON CITY APARTEMEN (LATUMEN",
    "originalStoreName": "SEASON CITY APARTEMEN (LATUMEN",
    "address": "Jl. Jembatan Besi No.33 , Jembatan Besi Tambora-Jakarta Barat",
    "areaManager": "Satrio Handoyo",
    "regionalManager": "Sariyo, SS"
  },
  {
    "bestieName": "Karlina Endah Puji Astuti",
    "storeCode": "0078",
    "storeName": "PURI BINTARO",
    "originalStoreName": "PURI BINTARO",
    "address": "Bintaro Jaya Sektor 9 Tangerang Jl.Maleo Raya Je No.5 / 30",
    "areaManager": "Satrio Handoyo",
    "regionalManager": "Sariyo, SS"
  },
  {
    "bestieName": "Karlina Endah Puji Astuti",
    "storeCode": "0269",
    "storeName": "GREEN LAKE",
    "originalStoreName": "GREEN LAKE",
    "address": "\"Rukan New Castle Blok  A No. 12,15,16   Jl. Green Lake City Boulevard Kec. Cipondoh,  Kota Tangerang 15147\"",
    "areaManager": "Satrio Handoyo",
    "regionalManager": "Sariyo, SS"
  },
  {
    "bestieName": "Karlina Endah Puji Astuti",
    "storeCode": "0001",
    "storeName": "CIBUBUR",
    "originalStoreName": "CIBUBUR",
    "address": "Jl. Alternatif Cibubur, Perumahan Raffles Hills,Cimangis Depok",
    "areaManager": "Satrio Handoyo",
    "regionalManager": "Sariyo, SS"
  },
  {
    "bestieName": "Karlina Endah Puji Astuti",
    "storeCode": "0577",
    "storeName": "RADEN SALEH DEPOK",
    "originalStoreName": "RADEN SALEH DEPOK",
    "address": "Jl. Raden Saleh RT 002 RW 005, Sukmajaya, Kec. Sukmajaya, Depok",
    "areaManager": "David Nurrahman",
    "regionalManager": "Ceacillia Rica Ekawati"
  },
  {
    "bestieName": "Karlina Endah Puji Astuti",
    "storeCode": "",
    "storeName": "METROPOLITAN TOWER (CILANDAK)",
    "originalStoreName": "METROPOLITAN TOWER (CILANDAK)",
    "address": "#N/A",
    "areaManager": "#N/A",
    "regionalManager": "#N/A"
  },
  {
    "bestieName": "Karlina Endah Puji Astuti",
    "storeCode": "0445",
    "storeName": "LENTENG AGUNG RAYA",
    "originalStoreName": "LENTENG AGUNG RAYA",
    "address": "Jl. Lenteng Agung Raya No.18, Serengseng sawah Jagakarsa, Jakarta Selatan",
    "areaManager": "David Nurrahman",
    "regionalManager": "Ceacillia Rica Ekawati"
  },
  {
    "bestieName": "Karlina Endah Puji Astuti",
    "storeCode": "0519",
    "storeName": "JAGAKARSA RAYA",
    "originalStoreName": "JAGAKARSA RAYA",
    "address": "Jl. Jagakarsa Raya No.234, RT10/RW03 Jagakarsa, Kec. Jagakarsa, Jakarta Selatan",
    "areaManager": "David Nurrahman",
    "regionalManager": "Ceacillia Rica Ekawati"
  },
  {
    "bestieName": "Karlina Endah Puji Astuti",
    "storeCode": "0586",
    "storeName": "JAGAKARSA RAYA 2",
    "originalStoreName": "JAGAKARSA RAYA 2",
    "address": "Jl. Raya Jagakarsa Kp.Kandang No.50, RT.6/RW.4 Kel, Kec. Jagakarsa, Jakarta Selatan",
    "areaManager": "David Nurrahman",
    "regionalManager": "Ceacillia Rica Ekawati"
  },
  {
    "bestieName": "Karlina Endah Puji Astuti",
    "storeCode": "0582",
    "storeName": "CHRYSANT GREEN PRAMUKA",
    "originalStoreName": "CHRYSANT GREEN PRAMUKA",
    "address": "Ruko Tower Chrysant Green Pramuka City Lt.GF Unit DP1/GF 08-11 &08A-11A Jl. Jenderal Ahmad Yani, Kec. Cempaka Putih, Jakarta Pusat",
    "areaManager": "Satrio Handoyo",
    "regionalManager": "Sariyo, SS"
  },
  {
    "bestieName": "Karlina Endah Puji Astuti",
    "storeCode": "0424",
    "storeName": "RAGUNAN RAYA",
    "originalStoreName": "RAGUNAN RAYA",
    "address": "Jl. Raya Ragunan No.2B 3, RT.2/RW.5, Jati Padang Pasar Minggu, Kota Jakarta Selatan",
    "areaManager": "Diki Effendi",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Karlina Endah Puji Astuti",
    "storeCode": "0463",
    "storeName": "KEMAKMURAN RAYA",
    "originalStoreName": "KEMAKMURAN RAYA",
    "address": "Jl. Kemakmuran Raya No.43 Mekar Jaya Kec. Sukmajaya, Kota Depok Jawa Barat",
    "areaManager": "Diki Effendi",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Karlina Endah Puji Astuti",
    "storeCode": "0618",
    "storeName": "TOLE ISKANDAR",
    "originalStoreName": "TOLE ISKANDAR",
    "address": "Jl. Tole Iskandar No. 8,Kel Sukmajaya, Kecamatan Sukmajaya,Depok Jawa Barat",
    "areaManager": "David Nurrahman",
    "regionalManager": "Ceacillia Rica Ekawati"
  },
  {
    "bestieName": "Karlina Endah Puji Astuti",
    "storeCode": "0623",
    "storeName": "CIPAYUNG JAYA DEPOK",
    "originalStoreName": "CIPAYUNG JAYA DEPOK",
    "address": "Jl. Raya Cipayung No.19, RT 001/RW 001Cipayung Jaya, Kec. Cipayung,Depok Jawa Barat",
    "areaManager": "David Nurrahman",
    "regionalManager": "Ceacillia Rica Ekawati"
  },
  {
    "bestieName": "Karlina Endah Puji Astuti",
    "storeCode": "0622",
    "storeName": "TOMANG RAYA 2",
    "originalStoreName": "TOMANG RAYA 2",
    "address": "Jl. Tomang Raya No.40B, RT.1/RW.3,Jatipulo Kec. Palmerah,Jakarta Barat",
    "areaManager": "Satrio Handoyo",
    "regionalManager": "Sariyo, SS"
  },
  {
    "bestieName": "Malik Ibrahim",
    "storeCode": "0019",
    "storeName": "KEMANG",
    "originalStoreName": "KEMANG",
    "address": "Jl.Kemang Raya No 31 Kel:Mampang Prapatan Kec. Bangka Raya",
    "areaManager": "Amir",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Malik Ibrahim",
    "storeCode": "0035",
    "storeName": "BIDAKARA 1 (GATOT SUBROTO)",
    "originalStoreName": "BIDAKARA 1 (GATOT SUBROTO)",
    "address": "Jalan Jendral Gatot Subroto Kav 53 , Pancoran , Jakarta Selatan 12870",
    "areaManager": "Mohhamad Sofyan",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Malik Ibrahim",
    "storeCode": "0060",
    "storeName": "PATRA JASA (GATOT SUBROTO)",
    "originalStoreName": "PATRA JASA (GATOT SUBROTO)",
    "address": "Jln. Gatot Subroto Kav 32-34  Jakarta 12950, Jakarta Selatan",
    "areaManager": "Amir",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Malik Ibrahim",
    "storeCode": "0074",
    "storeName": "BIDAKARA 2 (GATOT SUBROTO)",
    "originalStoreName": "BIDAKARA 2 (GATOT SUBROTO)",
    "address": "Jalan Jendral Gatot Subroto Kav 71-73 , Pancoran , Jakarta Selatan 12870",
    "areaManager": "Mohhamad Sofyan",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Malik Ibrahim",
    "storeCode": "0126",
    "storeName": "18 OFFICE PARK (TB SIMATUPANG)",
    "originalStoreName": "18 OFFICE PARK (TB SIMATUPANG)",
    "address": "18th Tower A Unit GF-04 Jl.TB Simatupang No.18 Kebagusan Jakarta 12520",
    "areaManager": "Eko Diyantoro",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Malik Ibrahim",
    "storeCode": "0137",
    "storeName": "MENARA GLOBAL (GATOT SUBROTO)",
    "originalStoreName": "MENARA GLOBAL (GATOT SUBROTO)",
    "address": "Jalan Jend. Gatot Subroto Kav. 27, RT.03 / RW.03  Jakarta Selatan 12950",
    "areaManager": "Amir",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Malik Ibrahim",
    "storeCode": "0172",
    "storeName": "THE MANHATTAN (TB SIMATUPANG)",
    "originalStoreName": "THE MANHATTAN (TB SIMATUPANG)",
    "address": "The Manhattan Square -  Mid Tower Jl. TB. Simatupang Kav. 1 S, Lantai Mezzanine (Unit B1) Pasar Minggu Jakarta Selatan 12560",
    "areaManager": "Amir Ashari",
    "regionalManager": "Muhammad Esa Mulya Nugraha"
  },
  {
    "bestieName": "Malik Ibrahim",
    "storeCode": "0231",
    "storeName": "SUDIRMAN TOWER CONDOMINIUM",
    "originalStoreName": "SUDIRMAN TOWER CONDOMINIUM",
    "address": "Jl.garsiun dalam rt 05 / rw 04 karet semanggi, kec setiabudi, jaksel",
    "areaManager": "Ahid",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Malik Ibrahim",
    "storeCode": "0291",
    "storeName": "POM BENSIN MARGONDA RAYA",
    "originalStoreName": "POM BENSIN MARGONDA RAYA",
    "address": "POM Pertamina 34.16402 Jl. Margonda no. 328, Kemirimuka,  Beji, Depok",
    "areaManager": "David Nurrahman",
    "regionalManager": "Ceacillia Rica Ekawati"
  },
  {
    "bestieName": "Malik Ibrahim",
    "storeCode": "0293",
    "storeName": "MORI TOWER (SUDIRMAN)",
    "originalStoreName": "MORI TOWER (SUDIRMAN)",
    "address": "Jakarta Mori Tower, Lantai 13, Jl. Jenderal Sudirman Kav. 40-41, Jakarta 10210",
    "areaManager": "Ardianto Prayogo",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Malik Ibrahim",
    "storeCode": "0328",
    "storeName": "MARGONDA RESIDENCE 3 APARTEMEN",
    "originalStoreName": "MARGONDA RESIDENCE 3 APARTEMEN",
    "address": "Apartement Margonda Residence 3, Jl. Margonda No.Kav. 88, Kemiri Muka, Kecamatan Beji, Kota Depok, Jawa Barat 16423",
    "areaManager": "David Nurrahman",
    "regionalManager": "Ceacillia Rica Ekawati"
  },
  {
    "bestieName": "Malik Ibrahim",
    "storeCode": "0410",
    "storeName": "DUREN TIGA RAYA",
    "originalStoreName": "DUREN TIGA RAYA",
    "address": "Jl. Duren Tiga Raya No.44, RT.8/RW.6, Duren Tiga Pancoran, Jakarta Selatan.",
    "areaManager": "Ayu Roma Tiur",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Malik Ibrahim",
    "storeCode": "0415",
    "storeName": "MAMPANG",
    "originalStoreName": "MAMPANG",
    "address": "Jl. Mampang Prpt. Raya 302 M & 302 N,Duren Tiga Jakarta Selatan",
    "areaManager": "Diki Effendi",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Malik Ibrahim",
    "storeCode": "0539",
    "storeName": "AMPERA RAYA",
    "originalStoreName": "AMPERA RAYA",
    "address": "Jl. Ampera Raya No.27 RT 008 RW 002 Cilandak Timur, Pasar Minggu, Jakarta Selatan",
    "areaManager": "Amir",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Malik Ibrahim",
    "storeCode": "0572",
    "storeName": "SATRIO",
    "originalStoreName": "SATRIO",
    "address": "Jl. Dr Satrio No.289 RT.1/RW.1, Kel. Karet Kuningan, Kec. Setiabudi, Jakarta Selatan 12940",
    "areaManager": "Rosita",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Malik Ibrahim",
    "storeCode": "0077",
    "storeName": "MARGONDA 2 (DEPOK)",
    "originalStoreName": "MARGONDA 2 (DEPOK)",
    "address": "Margonda Raya, Apartemen Margonda Residence 1 Dan 2 (Seberang Rm Mang Kabayan), Depok, Indonesia, 16424",
    "areaManager": "David Nurrahman",
    "regionalManager": "Ceacillia Rica Ekawati"
  },
  {
    "bestieName": "Malik Ibrahim",
    "storeCode": "0557",
    "storeName": "MARGONDA RAYA",
    "originalStoreName": "MARGONDA RAYA",
    "address": "Jl. Margonda No.277, Pondok Cina, Kec. Beji, Depok",
    "areaManager": "David Nurrahman",
    "regionalManager": "Ceacillia Rica Ekawati"
  },
  {
    "bestieName": "Malik Ibrahim",
    "storeCode": "0369",
    "storeName": "SPBU BP MARGONDA",
    "originalStoreName": "SPBU BP MARGONDA",
    "address": "Jl. Margonda No.126 Pondok Cina, Kec. Beji Depok - Jawa Barat",
    "areaManager": "David Nurrahman",
    "regionalManager": "Ceacillia Rica Ekawati"
  },
  {
    "bestieName": "Malik Ibrahim",
    "storeCode": "0329",
    "storeName": "MENARA BRILIAN (GATOT SUBROTO)",
    "originalStoreName": "MENARA BRILIAN (GATOT SUBROTO)",
    "address": "Menara BRILiaN, Lt.1, Minimarket I-17, Jl. Gatot Subroto No. 177A, RT 009 RW 01, Menteng Dalam, Tebet, Jakarta Selatan 12870",
    "areaManager": "Mohhamad Sofyan",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Malik Ibrahim",
    "storeCode": "0155",
    "storeName": "MANGKULUHUR CITY (GATOT SUBROT",
    "originalStoreName": "MANGKULUHUR CITY (GATOT SUBROT",
    "address": "Jl. Jendral Gatot Subroto Kav. 1-3 Unit Basement 02 No. 03 A, Setiabudi Jakarta Selatan 12930",
    "areaManager": "Ahid",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Malik Ibrahim",
    "storeCode": "0118",
    "storeName": "CETENNIAL TOWER (SUDIRMAN)",
    "originalStoreName": "CETENNIAL TOWER (SUDIRMAN)",
    "address": "Centenial Tower lt. LG Jl. Gatot Subroto Kav. 24-25 Jakarta Selatan",
    "areaManager": "Amir",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Malik Ibrahim",
    "storeCode": "0290",
    "storeName": "TRINITY (KUNINGAN)",
    "originalStoreName": "TRINITY (KUNINGAN)",
    "address": "Trinity Tower, Lantai 3 (area retail & foodcourt), Jl. H. R. Rasuna Said No. 6 RT. 2/RW. 5, Karet Kuningan, Setiabudi, Jakarta Selatan 12940",
    "areaManager": "Doni Ris Rinandar",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Malik Ibrahim",
    "storeCode": "0161",
    "storeName": "HAMPTONS PARK (CILANDAK)",
    "originalStoreName": "HAMPTONS PARK (CILANDAK)",
    "address": "Jl. Terogong Raya No. 18, Unit Lobby Utama Tower A, TA/GF/11 RT 10/RW 10, Cilandak Jakarta Selatan 12430",
    "areaManager": "Amir Ashari",
    "regionalManager": "Muhammad Esa Mulya Nugraha"
  },
  {
    "bestieName": "Malik Ibrahim",
    "storeCode": "0159",
    "storeName": "MRT BENDUNGAN HILIR",
    "originalStoreName": "MRT BENDUNGAN HILIR",
    "address": "Stasiun MRT Bendungan Hilir, Jl. Layang Non-Tol Kp.Melayu-Tanah Abang, RT.10/RW.11, Unit BNH 02, Setiabudi Jakarta Selatan 10250",
    "areaManager": "Ardianto Prayogo",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Malik Ibrahim",
    "storeCode": "0544",
    "storeName": "KEMANG 2",
    "originalStoreName": "KEMANG 2",
    "address": "Jl. Kemang Raya No.130, RT.3/RW.2,Bangka Kec. Mampang Prapatan,Jakarta Selatan",
    "areaManager": "Amir",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Malik Ibrahim",
    "storeCode": "0487",
    "storeName": "FATMAWATI RAYA 2",
    "originalStoreName": "FATMAWATI RAYA 2",
    "address": "Jl. RS. Fatmawati Raya No.31, RT.1/RW.3  Gandaria Selatan, Cilandak, Jakarta Selatan",
    "areaManager": "Muhammad Fadil",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Malik Ibrahim",
    "storeCode": "0348",
    "storeName": "FATMAWATI RAYA",
    "originalStoreName": "FATMAWATI RAYA",
    "address": "Jl. Fatmawati Raya no. 4D, RT.001/RW. 004, Kel. Cilandak Barat Jakarta Selatan",
    "areaManager": "Muhammad Fadil",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Malik Ibrahim",
    "storeCode": "0599",
    "storeName": "RS MEDISTRA",
    "originalStoreName": "RS MEDISTRA",
    "address": "RS Medistra Gedung 2 lt. 1, Jl. Gatot Subroto No.59,RT.1/RW.4 Kuningan Timur, Kec. Setiabudi Jakarta Selatan",
    "areaManager": "Sofyan",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Malik Ibrahim",
    "storeCode": "0591",
    "storeName": "KEBAGUSAN RAYA",
    "originalStoreName": "KEBAGUSAN RAYA",
    "address": "Jl. Raya Kebagusan RT 002 RW 004 kel. Kebagusan Kec. Pasar Minggu, Jakarta Selatan",
    "areaManager": "David Nurrahman",
    "regionalManager": "Ceacillia Rica Ekawati"
  },
  {
    "bestieName": "Malik Ibrahim",
    "storeCode": "0612",
    "storeName": "WARUNG BUNCIT",
    "originalStoreName": "WARUNG BUNCIT",
    "address": "Jl. Warung Buncit Raya 5, RT.4/RW.5,Kalibata Kec. Pancoran,Jakarta Selatan",
    "areaManager": "Diki Effendi",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Malik Ibrahim",
    "storeCode": "0625",
    "storeName": "SIAGA RAYA PEJATEN",
    "originalStoreName": "SIAGA RAYA PEJATEN",
    "address": "Jl. Siaga Raya No.6 RT 014, RW003,Pejaten Barat Kec. Pasar Minggu,Jakarta Selatan",
    "areaManager": "Diki Effendi",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Muhammad Fikri",
    "storeCode": "0289",
    "storeName": "TANGCITY (TANGERANG)",
    "originalStoreName": "TANGCITY (TANGERANG)",
    "address": "Ruko Premium Office Tang City Blok H No.16 Jl. Jend.Sudirman No. 1 Kel. Babakan,  Kec. Cikokol, Tangerang 15118",
    "areaManager": "Muhammad Alif",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Muhammad Fikri",
    "storeCode": "0068",
    "storeName": "KIAT EKA SARI SERANG",
    "originalStoreName": "KIAT EKA SARI SERANG",
    "address": "Jl. Raya Serang Kragilan, 42184 Banten",
    "areaManager": "Hikmatullah",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Muhammad Fikri",
    "storeCode": "0094",
    "storeName": "CHANDRA ASRI CILEGON",
    "originalStoreName": "CHANDRA ASRI CILEGON",
    "address": "PT. Chandra Asri Petrochemical, JL Brigadir Jendral katamso No.40",
    "areaManager": "Hikmatullah",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Muhammad Fikri",
    "storeCode": "0165",
    "storeName": "KOTA AYODHYA (TANGERANG)",
    "originalStoreName": "KOTA AYODHYA (TANGERANG)",
    "address": "Jl. MH Thamrin No. 17 Unit Tower Coral C-05  Tangerang Banten 15117",
    "areaManager": "Muhammad Alif",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Muhammad Fikri",
    "storeCode": "0202",
    "storeName": "PLAZA OLEOS (TB SIMATUPANG)",
    "originalStoreName": "PLAZA OLEOS (TB SIMATUPANG)",
    "address": "Jl. TB. Simatupang Kav. 53A, Lower Ground Floor - Unit A, Pasar Minggu Jakarta Selatan 12550",
    "areaManager": "Eko Diyantoro",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Muhammad Fikri",
    "storeCode": "0643",
    "storeName": "TB SIMATUPANG",
    "originalStoreName": "MENARA FIF (TB SIMATUPANG)",
    "address": "Menara FIF Jl. TB Simatupang Kav.15 4 1, Rt4/RW unit Selasar ATM Center,12440 Jakarta Selatan",
    "areaManager": "Amir Ashari",
    "regionalManager": "Muhammad Esa Mulya Nugraha"
  },
  {
    "bestieName": "Muhammad Fikri",
    "storeCode": "0247",
    "storeName": "SCIENTIA RESIDENCE",
    "originalStoreName": "SCIENTIA RESIDENCE",
    "address": "Scientia Residence Tower, Jl. Boulevard Raya Gading Serpong No.16, Ruko Scientia RSR 008 dan 009, Serpong, 15810, Tangerang",
    "areaManager": "Muhammad Alif",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Muhammad Fikri",
    "storeCode": "0261",
    "storeName": "KARAWACI",
    "originalStoreName": "KARAWACI",
    "address": "Ruko Taman Ubud Karawaci Jln. Taman Permata Blok B16 No. 11. RT 006/ RW 021 Binong,  Curuq, Tangerang",
    "areaManager": "Ahmad Subhan Maulana",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Muhammad Fikri",
    "storeCode": "0285",
    "storeName": "CHANDRA ASRI 2 CILEGON",
    "originalStoreName": "CHANDRA ASRI 2 CILEGON",
    "address": "PT.  Chandra Asri Petrochemical, Tbk Jl.  Brigadir Jendral Katamso No. 40  Cilegon",
    "areaManager": "Hikmatullah",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Muhammad Fikri",
    "storeCode": "0342",
    "storeName": "BENTON JUNCTION",
    "originalStoreName": "BENTON JUNCTION",
    "address": "Jl. Boulevard Palem Raya GF Unit No.38#16, Lippo Karawaci 1200, Curuh, Neglasari, Kelapa Dua,Tangerang, Banten 15810",
    "areaManager": "Ahmad Subhan Maulana",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Muhammad Fikri",
    "storeCode": "0364",
    "storeName": "CHANDRA ASRI PP",
    "originalStoreName": "CHANDRA ASRI PP",
    "address": "Jl. Raya Anyer-Sirih No.KM. 123, Gunungsugih Ciwandan Cilegon Banten Jawa Barat",
    "areaManager": "Hikmatullah",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Muhammad Fikri",
    "storeCode": "0367",
    "storeName": "ANIVA GADING SERPONG",
    "originalStoreName": "ANIVA GADING SERPONG",
    "address": "Aniva Junction F/16 & F/17 Medang, kec. Pagedangan Gading Serpong Tangerang",
    "areaManager": "Muhammad Alif",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Muhammad Fikri",
    "storeCode": "0412",
    "storeName": "PAHLAWAN REMPOA",
    "originalStoreName": "PAHLAWAN REMPOA",
    "address": "Jl. Pahlawan No.45, RT.1/RW.7, Rempoa, Ciputat timur, tangerang selatan, Banten",
    "areaManager": "Adjie Arulan Isnain",
    "regionalManager": "Bop Yacobis Yoseph"
  },
  {
    "bestieName": "Muhammad Fikri",
    "storeCode": "0482",
    "storeName": "REST AREA KM 43 A",
    "originalStoreName": "REST AREA KM 43 A",
    "address": "Jalan Tol Jakarta-Merak KM. 43, Pabuaran, Jayanti, Sukamurni, Kec. Balaraja, Kab. Tangerang, Banten 15610 Jakarta Selatan",
    "areaManager": "Hikmatullah",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Muhammad Fikri",
    "storeCode": "0496",
    "storeName": "PRABU KIAN SANTANG PERIUK TGR",
    "originalStoreName": "PRABU KIAN SANTANG PERIUK TGR",
    "address": "Jl. Prabu Kian Santang No.128 Periuk, Kec. Periuk, Kota Periuk Banten",
    "areaManager": "Hikmatullah",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Muhammad Fikri",
    "storeCode": "0534",
    "storeName": "VILLA REGENCY II",
    "originalStoreName": "VILLA REGENCY II",
    "address": "Villa Tangerang Regensi II Blok AE-1/4, Gelam Jaya, Kec. Pasar Kemis, Tangerang - Banten",
    "areaManager": "Hikmatullah",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Muhammad Fikri",
    "storeCode": "0082",
    "storeName": "TALAVERA OFFICE PARK (SIMATUPA",
    "originalStoreName": "TALAVERA OFFICE PARK (SIMATUPA",
    "address": "Jl. Tb Simatupang Kav 22-26 Cilandak Jakarta Selatan",
    "areaManager": "Amir Ashari",
    "regionalManager": "Muhammad Esa Mulya Nugraha"
  },
  {
    "bestieName": "Muhammad Fikri",
    "storeCode": "0469",
    "storeName": "CIATER RAYA",
    "originalStoreName": "CIATER RAYA",
    "address": "Ruko victory Jl. Ciater Raya, RT.5/RW.7, Ciater Kec. Serpong, Kota Tangerang Selatan, Banten",
    "areaManager": "Eko Diyantoro",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Muhammad Fikri",
    "storeCode": "0301",
    "storeName": "GEDUNG HIJAU (P.PINANG)",
    "originalStoreName": "GEDUNG HIJAU (P.PINANG)",
    "address": "Jl. Terusan Gedung Hijau No. 2, Blok PA Persil No. 11, RT/RW : 012/13, Kel. Pondok Pinang, Kec. Kebayoran Lama, Jakarta Selatan 12310",
    "areaManager": "Amir Ashari",
    "regionalManager": "Muhammad Esa Mulya Nugraha"
  },
  {
    "bestieName": "Muhammad Fikri",
    "storeCode": "0378",
    "storeName": "UIN CIPUTAT",
    "originalStoreName": "UIN CIPUTAT",
    "address": "Ruko Green Plaza No. 1, Jl. Ir. H. Juanda No. 95 Ciputat, Tangerang Selatan",
    "areaManager": "Adjie Arulan Isnain",
    "regionalManager": "Bop Yacobis Yoseph"
  },
  {
    "bestieName": "Muhammad Fikri",
    "storeCode": "0357",
    "storeName": "CINERE 8",
    "originalStoreName": "CINERE 8",
    "address": "Jl. Cinere Raya No. 8, Unit 3 & 4 RT002/RW.012 Kel. Cinere, Depok - Jawa Barat",
    "areaManager": "Adjie Arulan Isnain",
    "regionalManager": "Bop Yacobis Yoseph"
  },
  {
    "bestieName": "Muhammad Fikri",
    "storeCode": "0570",
    "storeName": "CIPUTAT RAYA",
    "originalStoreName": "CIPUTAT RAYA",
    "address": "Jl. Ciputat Raya No.97 1, RT.1/RW.11 Pondok Pinang Kec. Kebayoran Lama, Jakarta Selatan",
    "areaManager": "Adjie Arulan Isnain",
    "regionalManager": "Bop Yacobis Yoseph"
  },
  {
    "bestieName": "Muhammad Fikri",
    "storeCode": "",
    "storeName": "SYNERGY BUILDING (ALAM SUTERA)",
    "originalStoreName": "SYNERGY BUILDING (ALAM SUTERA)",
    "address": "Jl.Jalur Sutera Barat No.17 alam Sutera unit South Parking Zone,Pinang Tanggerang",
    "areaManager": "Ahmad Subhan Maulana",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Muhammad Fikri",
    "storeCode": "0297",
    "storeName": "PROMINENCE TOWER (ALAM SUTRA)",
    "originalStoreName": "PROMINENCE TOWER (ALAM SUTRA)",
    "address": "The Prominence Office Tower Alam Sutra, Lantai LG - Unit LG6, Jl. Jalur Sutera Barat No.15, RT.003/RW.006, Panunggangan Timur, Alam Sutera, Tangerang, Banten 15143",
    "areaManager": "Ahmad Subhan Maulana",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Muhammad Fikri",
    "storeCode": "0204",
    "storeName": "BROOKLYN (ALAM SUTRA)",
    "originalStoreName": "BROOKLYN (ALAM SUTRA)",
    "address": "Brooklyn Soho & Suites Jl. Raya Boulevard Alam Sutera, Shop Retail Arcade Tower A/RA-01 Serpong Utara, Tangerang Selatan Banten 15320",
    "areaManager": "Ahmad Subhan Maulana",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Muhammad Fikri",
    "storeCode": "0529",
    "storeName": "MOH KAHFI 1",
    "originalStoreName": "MOH KAHFI 1",
    "address": "Jl. Moh. Kahfi 1 No.97, RT.2/RW.1 Jagakarsa Kec. Jagakarsa, Jakarta Selatan Jakarta",
    "areaManager": "Diki Effendi",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Muhammad Fikri",
    "storeCode": "0590",
    "storeName": "IR. H JUANDA CIPUTAT",
    "originalStoreName": "IR. H JUANDA CIPUTAT",
    "address": "Jl. Ir H. Juanda No.6, Cireundeu RT 001/RW 008  Kec.Ciputat Timur, Tangerang Selatan",
    "areaManager": "Adjie Arulan Isnain",
    "regionalManager": "Bop Yacobis Yoseph"
  },
  {
    "bestieName": "Muhammad Fikri",
    "storeCode": "0589",
    "storeName": "BOROBUDUR RAYA",
    "originalStoreName": "BOROBUDUR RAYA",
    "address": "Jl. Borobudur Raya No. 45-45A,  Cibodas Baru, Cibodas Tangerang - Banten",
    "areaManager": "Subhan",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Muhammad Fikri",
    "storeCode": "0604",
    "storeName": "WR. SUPRATMAN CIPUTAT",
    "originalStoreName": "WR. SUPRATMAN CIPUTAT",
    "address": "Jl. W R Supratman RT 003/RW 004 Cemp. Putih Kec. Ciputat,Tangerang Selatan Banten",
    "areaManager": "AM - Adjie",
    "regionalManager": "RM - Bop"
  },
  {
    "bestieName": "Muhammad Fikri",
    "storeCode": "0614",
    "storeName": "RAJEG RAYA",
    "originalStoreName": "RAJEG RAYA",
    "address": "Jl. Raya Rajeg No.13, SukamanahKec. Rajeg, Tangerang Banten",
    "areaManager": "Hikmatullah",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Muhammad Fikri",
    "storeCode": "0629",
    "storeName": "PONDOK CABE",
    "originalStoreName": "PONDOK CABE",
    "address": "Jl. Pd. Cabe Raya No.40, Pd. Cabe Udik Kec. Pamulang, Tangerang Selatan Banten",
    "areaManager": "Alif",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Muhammad Fikri",
    "storeCode": "0616",
    "storeName": "HONORIS RAYA",
    "originalStoreName": "HONORIS RAYA",
    "address": "Jl. Honoris Raya No.RV 03-04, RT.008RW.002 Kelapa Indah, Kec. Tangerang,Tangerang Banten",
    "areaManager": "Subhan",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Muhammad Fikri",
    "storeCode": "0617",
    "storeName": "ABDUL FATAH CICERI",
    "originalStoreName": "ABDUL FATAH CICERI",
    "address": "Jl. KH Abdul Fatah Hasan No.18,Ciceri Indah Sumurpecung, Kec. Serang,Serang Banten",
    "areaManager": "Hikmatullah",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Muhammad Fikri",
    "storeCode": "0630",
    "storeName": "MERPATI RAYA",
    "originalStoreName": "MERPATI RAYA",
    "address": "Jl. Merpati Raya No.53, Sawah Lama Kec. Ciputat, Tangerang Selatan Banten",
    "areaManager": "Adjie Arulan Isnain",
    "regionalManager": "Bop Yacobis Yoseph"
  },
  {
    "bestieName": "Muhammad Fikri",
    "storeCode": "0632",
    "storeName": "DEWI SARTIKA CIPUTAT",
    "originalStoreName": "DEWI SARTIKA CIPUTAT",
    "address": "Jl. Imam Bonjol, RT.002/RW.004, Kel. Karawaci Kec. Karawaci, Tangerang Banten",
    "areaManager": "Rico",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Muhammad Fikri",
    "storeCode": "0628",
    "storeName": "MERDEKA RAYA",
    "originalStoreName": "Merdeka Raya",
    "address": "Jl. Raya Merdeka, RT 002 RW 003, Pabuaran Kec. Karawaci, Tangerang Banten",
    "areaManager": "Subhan",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Novilya Dwi Rahman",
    "storeCode": "0435",
    "storeName": "PONDOK KELAPA RAYA",
    "originalStoreName": "PONDOK KELAPA RAYA",
    "address": "Jl. Pd. Kelapa Raya No.1, RT.10/RW.11,  Pd. Kelapa, Kec. Duren Sawit, Kota Jakarta Timur, Jakarta",
    "areaManager": "Rheza Fakhrian Sampurno",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Novilya Dwi Rahman",
    "storeCode": "0200",
    "storeName": "RNI WASKITA (MT HARYONO)",
    "originalStoreName": "RNI WASKITA (MT HARYONO)",
    "address": "Jl. Letjen M.T Haryono Kel. Kampung Melayu Kec. Jatinegara Jakarta Timur 13330",
    "areaManager": "Ikhwan Nurfalah",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Novilya Dwi Rahman",
    "storeCode": "0568",
    "storeName": "PONDOK KOPI 2",
    "originalStoreName": "PONDOK KOPI 2",
    "address": "Jl. Robusta Raya Blok C No 11 RT.1/RW.3, Pondok Kopi, Kec. Duren Sawit, Jakarta Timur",
    "areaManager": "Abdul Wahed",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Novilya Dwi Rahman",
    "storeCode": "0388",
    "storeName": "PONDOK KOPI",
    "originalStoreName": "PONDOK KOPI",
    "address": "Jl. Nusa Indah Blok 40 No.17B, RT.13/RW.3, Malaka Jaya Duren Sawit Jakarta Timur",
    "areaManager": "Abdul Wahed",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Novilya Dwi Rahman",
    "storeCode": "0249",
    "storeName": "INTILAND TOWER (SUDIRMAN)",
    "originalStoreName": "INTILAND TOWER (SUDIRMAN)",
    "address": "Gedung Intiland Tower, Jalan Jend. Sudirman No.32 Lower Ground, Tanah Abang 10220, Jakarta Pusat",
    "areaManager": "Ardianto Prayogo",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Novilya Dwi Rahman",
    "storeCode": "0479",
    "storeName": "PULO GEBANG RAYA",
    "originalStoreName": "PULO GEBANG RAYA",
    "address": "Jl. Raya Pulo Gebang No.45, RT.1/RW.4, Pulo Gebang, Kec. Cakung, Kota Jakarta Timur, Jakarta, 13950",
    "areaManager": "Muhamad Angkih Maulana",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Novilya Dwi Rahman",
    "storeCode": "0490",
    "storeName": "PENGGILINGAN RAYA",
    "originalStoreName": "PENGGILINGAN RAYA",
    "address": "Jl. Raya Penggilingan No. 11 Penggilingan Kec. Cakung, Kota Jakarta Timur",
    "areaManager": "Dede Ma'rip",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Novilya Dwi Rahman",
    "storeCode": "0014",
    "storeName": "PTC",
    "originalStoreName": "PTC",
    "address": "Jl Bekasi Raya Rw 03 Km 21 ,Rawa Terate ,Cakung Jakarta Timur 13920",
    "areaManager": "Dede Ma'rip",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Novilya Dwi Rahman",
    "storeCode": "0133",
    "storeName": "MENARA IMPERIUM (KUNINGAN)",
    "originalStoreName": "MENARA IMPERIUM (KUNINGAN)",
    "address": "Menara Imperium Ruang Kantor LG 02 Jl. HR. Rasuna Said kav. 1 Jakarta 12980",
    "areaManager": "Doni Ris Rinandar",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Novilya Dwi Rahman",
    "storeCode": "0153",
    "storeName": "PURI MATARI 2 (SETIA BUDI)",
    "originalStoreName": "PURI MATARI 2 (SETIA BUDI)",
    "address": "Gedung Puri Matari 2 Jl. HR. Rasuna Said Kav. H1-2 Unit Ground Floor Setiabudi Jakarta Selatan 12920",
    "areaManager": "Lian Rush",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Novilya Dwi Rahman",
    "storeCode": "0125",
    "storeName": "GRAND RUBINA (KUNINGAN)",
    "originalStoreName": "GRAND RUBINA (KUNINGAN)",
    "address": "Generali Tower at Gran Rubina Business Park Kawasan Rasuna Epicentrum – Lantai 1 Unit C Jakarta Selatan",
    "areaManager": "Doni Ris Rinandar",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Novilya Dwi Rahman",
    "storeCode": "0431",
    "storeName": "PLAZA FESTIVAL",
    "originalStoreName": "PLAZA FESTIVAL",
    "address": "Plaza Festival UG -01, Jl. H. R. Rasuna Said No.9 Karet Kuningan, Setiabudi Jakarta Selatan",
    "areaManager": "Doni Ris Rinandar",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Novilya Dwi Rahman",
    "storeCode": "0076",
    "storeName": "THE EAST (MEGA KUNINGAN)",
    "originalStoreName": "THE EAST (MEGA KUNINGAN)",
    "address": "Jl. Dr. Ide Anak Agung Gde Agung Kav E3.2 No.1 - Jakarta 12950",
    "areaManager": "Mohhamad Sofyan",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Novilya Dwi Rahman",
    "storeCode": "0048",
    "storeName": "MENARA PRIMA (MEGA KUNINGAN)",
    "originalStoreName": "MENARA PRIMA (MEGA KUNINGAN)",
    "address": "Jl.Dr.Ide Anak Agung Gede Agung Blok G.2 (Jl.Lingkar Mega Kuningan)",
    "areaManager": "Mohhamad Sofyan",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Novilya Dwi Rahman",
    "storeCode": "0114",
    "storeName": "BELLAGIO (MEGA KUNINGAN)",
    "originalStoreName": "BELLAGIO (MEGA KUNINGAN)",
    "address": "Belagio Mall Jl. Mega Kuningan Barat No.3 Kav E4 unit OG-01 Kuningan Timur Jakarta Selatan",
    "areaManager": "Ahid",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Novilya Dwi Rahman",
    "storeCode": "0284",
    "storeName": "RAJAWALI PLACE (KUNINGAN)",
    "originalStoreName": "RAJAWALI PLACE (KUNINGAN)",
    "address": "Rajawali Place, RT.5/RW.1, Kuningan, Setia Budi, Setiabudi, South Jakarta City, Jakarta 12910",
    "areaManager": "Doni Ris Rinandar",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Novilya Dwi Rahman",
    "storeCode": "0189",
    "storeName": "COHIVE (MEGA KUNINGAN)",
    "originalStoreName": "COHIVE (MEGA KUNINGAN)",
    "address": "Co-Retail Area CoHive 101, Jl. Mega Kuningan Barat Blok E.4.7 No.1, Retail Area : CoHive 101/GF, Setiabudi Jakarta Selatan 12950",
    "areaManager": "Ahid",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Novilya Dwi Rahman",
    "storeCode": "0117",
    "storeName": "SOPO DEL TOWER (MEGA KUNINGAN)",
    "originalStoreName": "SOPO DEL TOWER (MEGA KUNINGAN)",
    "address": "Sopo del Office Tower & Life Style  Lower Ground, unit LG-08 Jl. Mega Kuningan Barat III Lot 10.1-6  Kawasan Mega Kuningan Jakarta Selatan",
    "areaManager": "Mohhamad Sofyan",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Novilya Dwi Rahman",
    "storeCode": "0063",
    "storeName": "MENARA KARYA (KUNINGAN)",
    "originalStoreName": "MENARA KARYA (KUNINGAN)",
    "address": "Jalan H.R Rasuna Said Blok X-5 Kav.1-2 Jakarta Selatan",
    "areaManager": "Mohhamad Sofyan",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Novilya Dwi Rahman",
    "storeCode": "0059",
    "storeName": "TEMPO SCAN TOWER (KUNINGAN)",
    "originalStoreName": "TEMPO SCAN TOWER (KUNINGAN)",
    "address": "Jl. Hr. Rasuna Said Kav. 3-4, Jakarta 12950.",
    "areaManager": "Mohhamad Sofyan",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Novilya Dwi Rahman",
    "storeCode": "0255",
    "storeName": "MENARA PALMA (KUNINGAN )",
    "originalStoreName": "MENARA PALMA (KUNINGAN )",
    "address": "Menara Palma Lt. B1 Jl. HR Rasuna Said Kav. VI No.9, Kuningan Timur, Setiabudi, Jakarta Selatan",
    "areaManager": "Mohhamad Sofyan",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Novilya Dwi Rahman",
    "storeCode": "0310",
    "storeName": "CYBER 2 (KUNINGAN)",
    "originalStoreName": "CYBER 2 (KUNINGAN)",
    "address": "CYBER 2 TOWER, Basement 1 Unit C, JI. H.R. Rasuna Said Kav. X-5 No. 13, Kuningan, Jakarta Selatan",
    "areaManager": "Mohhamad Sofyan",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Novilya Dwi Rahman",
    "storeCode": "0316",
    "storeName": "MENARA KADIN (SETIABUDI)",
    "originalStoreName": "MENARA KADIN (SETIABUDI)",
    "address": "Menara Kadin, Basement 1, Jl. HR Rasuna Said blok X-5, Kav.  2&3, Jakarta Selatan",
    "areaManager": "Mohhamad Sofyan",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Novilya Dwi Rahman",
    "storeCode": "0559",
    "storeName": "KOMODOR HALIM",
    "originalStoreName": "KOMODOR HALIM",
    "address": "Jl. Komodor Halim Perdana Kusuma No.1, RT.3/RW.7, Halim Perdanakusuma, Kec. Makasar, Jakarta Timur, Jakarta, 13610",
    "areaManager": "Reinaldi",
    "regionalManager": "Ceacillia Rica Ekawati"
  },
  {
    "bestieName": "Novilya Dwi Rahman",
    "storeCode": "",
    "storeName": "PARKIR BANDARA HALIM",
    "originalStoreName": "PARKIR BANDARA HALIM",
    "address": "Tenant Landside No.18 Bandar Udara Internasional Halim Perdanakusuma, RT.1/RW.9, Halim Perdana Kusumah, Kec. Makasar, Kota Jakarta Timur",
    "areaManager": "Reinaldi",
    "regionalManager": "Ceacillia Rica Ekawati"
  },
  {
    "bestieName": "Novilya Dwi Rahman",
    "storeCode": "0314",
    "storeName": "KARET PEDURENAN",
    "originalStoreName": "KARET PEDURENAN",
    "address": "Jl. Pedurenan Masjid Raya No. 46 G&H, Kec. Setiabudi,  Kel. Karet Kuningan. Jakarta Selatan",
    "areaManager": "Doni Ris Rinandar",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Novilya Dwi Rahman",
    "storeCode": "0566",
    "storeName": "REST AREA KM 6 B",
    "originalStoreName": "REST AREA KM 6 B",
    "address": "Jl. Tol Jakarta - Cikampek, RT.006/RW.002 Jatibening Baru, Pondok Gede, Bekasi - Jawa Barat",
    "areaManager": "Rheza Fakhrian Sampurno",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Novilya Dwi Rahman",
    "storeCode": "0587",
    "storeName": "H. NAMAN",
    "originalStoreName": "H. NAMAN",
    "address": "Jl. H. Naman No.31, RT 013 RW 003, Kel. Pondok Kopi, Kec. Duren Sawit,  Jakarta Timur",
    "areaManager": "Abdul Wahed",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Rani Ismawati",
    "storeCode": "0195",
    "storeName": "CITRA LIVING APARTEMEN (KALIDE",
    "originalStoreName": "CITRA LIVING APARTEMEN (KALIDE",
    "address": "Apartemen Citra Living, Lantai Dasar Lobby Apartemen Citra Living - Citra 7 Extension Retail A unit 1 s/d 5. kalideres Jakarta Barat 11840",
    "areaManager": "Variz Nurhalifah",
    "regionalManager": "Kamaludin"
  },
  {
    "bestieName": "Rani Ismawati",
    "storeCode": "0075",
    "storeName": "OASIS MITRA APARTEMEN",
    "originalStoreName": "OASIS MITRA APARTEMEN",
    "address": "Jl. Senen Raya No. 135-137 Kel. Senen 10410 Kec. Senen Jakarta Pusat",
    "areaManager": "Irmawati",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Rani Ismawati",
    "storeCode": "0443",
    "storeName": "JAKSA KEBON SIRIH",
    "originalStoreName": "JAKSA KEBON SIRIH",
    "address": "Jl. Jaksa No. 14 RT 13/02 Kel. Kebon Sirih Menteng Jakarta Pusat",
    "areaManager": "Rahmat Nopriansyah",
    "regionalManager": "Ceacillia Rica Ekawati"
  },
  {
    "bestieName": "Rani Ismawati",
    "storeCode": "0526",
    "storeName": "SUNGAI LANDAK CILINCING",
    "originalStoreName": "SUNGAI LANDAK CILINCING",
    "address": "Jl. Cilincing Landak No.8, RT.4/RW.8, Kel.Cilincing, Kec. Cilincing, jakarta Utara",
    "areaManager": "Dede Ma'rip",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Rani Ismawati",
    "storeCode": "0418",
    "storeName": "GRAHA HANURATA (KEBON SIRIH)",
    "originalStoreName": "GRAHA HANURATA (KEBON SIRIH)",
    "address": "Lobby Gedung Hanurata, Jl. Kebon Sirih No.67-69 Kb. Sirih, Kec. Menteng, Kota Jakarta Pusat",
    "areaManager": "Rahmat Nopriansyah",
    "regionalManager": "Ceacillia Rica Ekawati"
  },
  {
    "bestieName": "Rani Ismawati",
    "storeCode": "0564",
    "storeName": "KEMAYORAN GEMPOL",
    "originalStoreName": "KEMAYORAN GEMPOL",
    "address": "Jl. Kemayoran Gempol No.16 RT.10/RW.8 Kec. Kemayoran, Jakarta Pusat",
    "areaManager": "Irmawati",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Rani Ismawati",
    "storeCode": "0111",
    "storeName": "MEDITERANIA PALACE (KEMAYORAN)",
    "originalStoreName": "MEDITERANIA PALACE (KEMAYORAN)",
    "address": "Apartemen Mediterania Palace Residence Unit LG/B  Jl. Landas Pacu Selatan Blok A1 Kav.2 Jakarta Pusat 10630",
    "areaManager": "Irmawati",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Rani Ismawati",
    "storeCode": "0163",
    "storeName": "MAPLE PARK (SUNTER)",
    "originalStoreName": "MAPLE PARK (SUNTER)",
    "address": "Apartemen Maple Park, Unit TB/G/R A-803 dan A-805, Jl. HBR Motik/Sunter Muara Raya Blok A No. 3-4 Tanjung Priok Jakarta Utara 14350",
    "areaManager": "Irmawati",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Rani Ismawati",
    "storeCode": "0441",
    "storeName": "DANAU AGUNG 2",
    "originalStoreName": "DANAU AGUNG 2",
    "address": "Jl. Danau Agung 2 No.43, Sunter Agung, Kec. Tj. Priok, Jakarta Utara",
    "areaManager": "Rahmat Widodo",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Rani Ismawati",
    "storeCode": "0236",
    "storeName": "SUNTER RAYA",
    "originalStoreName": "SUNTER RAYA",
    "address": "Jalan Danau Sunter Utara Blok B 36A No. 19 Tanjung Priok, 14350, Jakarta Utara",
    "areaManager": "Rahmat Widodo",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Rani Ismawati",
    "storeCode": "0576",
    "storeName": "AMPERA PADEMANGAN BARAT",
    "originalStoreName": "AMPERA PADEMANGAN BARAT",
    "address": "Jl. Ampera 7 Jl. Budi Mulia No. 8N-8O, RT.9/RW.15 Pademanga barat, Kec. Pademangan, Jakarta Utara",
    "areaManager": "Poltak Boy Martins Ramayanto Siburian",
    "regionalManager": "Muhammad Esa Mulya Nugraha"
  },
  {
    "bestieName": "Rani Ismawati",
    "storeCode": "0240",
    "storeName": "AHM PLANT 2 SUNTER",
    "originalStoreName": "AHM PLANT 2 SUNTER",
    "address": "Jalan Raya Pegangsaan 2 Km 2.2, Kelapa Gading, 14250, Jakarta Utara",
    "areaManager": "Dede Ma'rip",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Rani Ismawati",
    "storeCode": "0051",
    "storeName": "TOYOTA HO SUNTER",
    "originalStoreName": "TOYOTA HO SUNTER",
    "address": "Jl. Yos Sudarso No.1 Sunter 14330 Jakarta Utara",
    "areaManager": "Nuryaman",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Rani Ismawati",
    "storeCode": "0055",
    "storeName": "TOYOTA PLANT 2 SUNTER",
    "originalStoreName": "TOYOTA PLANT 2 SUNTER",
    "address": "Jl. Gaya Motor Ii Rt 09/09 Sungai Bambu",
    "areaManager": "Nuryaman",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Rani Ismawati",
    "storeCode": "0100",
    "storeName": "ADM ASSEMBLY PLANT 4 SUNTER",
    "originalStoreName": "ADM ASSEMBLY PLANT 4 SUNTER",
    "address": "Jl. Gaya Motor Barat No.3 Sunter II Jakarta Utara 14330",
    "areaManager": "Rahmat Widodo",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Rani Ismawati",
    "storeCode": "0033",
    "storeName": "TOYOTA PLANT 1 SUNTER",
    "originalStoreName": "TOYOTA PLANT 1 SUNTER",
    "address": "Jl. Laksda Yos Sudarso Sunter 1, RT.2/RW.9, Sunter Jaya, Tj. Priok, Kota Jakarta Utara, Daerah Khusus Ibukota Jakarta 14350",
    "areaManager": "Nuryaman",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Rani Ismawati",
    "storeCode": "",
    "storeName": "HAYAM WURUK 108",
    "originalStoreName": "HAYAM WURUK 108",
    "address": "Hayam Wuruk 108 (Unit Samping Burger King) Jl. Hayam Wuruk Raya No.108 Jakarta 11160",
    "areaManager": "Poltak Boy Martins Ramayanto Siburian",
    "regionalManager": "Muhammad Esa Mulya Nugraha"
  },
  {
    "bestieName": "Rani Ismawati",
    "storeCode": "0096",
    "storeName": "ADM HO SUNTER",
    "originalStoreName": "ADM HO SUNTER",
    "address": "Jl. Gaya Motor III No. 5 Sunter II Jakarta Utara 14330",
    "areaManager": "Rahmat Widodo",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Rani Ismawati",
    "storeCode": "0098",
    "storeName": "ADM STAMPING PLANT 1 SUNTER",
    "originalStoreName": "ADM STAMPING PLANT 1 SUNTER",
    "address": "Jl. Gaya Motor II  Sunter II No.2 Jakarta Utara 14330",
    "areaManager": "Rahmat Widodo",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Rani Ismawati",
    "storeCode": "0451",
    "storeName": "KEPU SELATAN",
    "originalStoreName": "KEPU SELATAN",
    "address": "Jl. Kepu Sel. No.45, RT.1/RW.9, Kemayoran Kemayoran, Kota Jakarta Pusat Jakarta",
    "areaManager": "Irmawati",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Rani Ismawati",
    "storeCode": "0224",
    "storeName": "BIAK",
    "originalStoreName": "BIAK",
    "address": "Jl. Biak No. 52, Cideng, Gambir, Jakarta Pusat",
    "areaManager": "Muhammad Fadil",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Rani Ismawati",
    "storeCode": "0464",
    "storeName": "SUMUR BATU RAYA",
    "originalStoreName": "SUMUR BATU RAYA",
    "address": "Jl. Sumur Batu Raya No.45, RT.16/RW.2, Sumur Batu, Kec. Kemayoran, Kota Jakarta Pusat, Jakarta",
    "areaManager": "Nuryaman",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Rani Ismawati",
    "storeCode": "0210",
    "storeName": "GRAHA MR 21 (MENTENG)",
    "originalStoreName": "GRAHA MR 21 (MENTENG)",
    "address": "Jl. Menteng Raya No. 21 RT.1 / RW.10,Unit Suite 101 Jakarta Pusat",
    "areaManager": "Taufiq Qurohman",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Rani Ismawati",
    "storeCode": "0263",
    "storeName": "GEDUNG JAYA (THAMRIN)",
    "originalStoreName": "GEDUNG JAYA (THAMRIN)",
    "address": "Jl. M.H. Thamrin No.12, RT.2/RW.1,Kb. Sirih, Kec. Menteng, Jakarta Pusat 10340",
    "areaManager": "Rahmat Nopriansyah",
    "regionalManager": "Ceacillia Rica Ekawati"
  },
  {
    "bestieName": "Rani Ismawati",
    "storeCode": "0394",
    "storeName": "SABANG KEBON SIRIH",
    "originalStoreName": "SABANG KEBON SIRIH",
    "address": "Jl. H Agus Salim No. 54 Kebon Sirih Menteng Jakarta Pusat",
    "areaManager": "Rahmat Nopriansyah",
    "regionalManager": "Ceacillia Rica Ekawati"
  },
  {
    "bestieName": "Rani Ismawati",
    "storeCode": "0154",
    "storeName": "ASTRA INTERNATIONAL (SUNTER)",
    "originalStoreName": "ASTRA INTERNATIONAL (SUNTER)",
    "address": "Gedung Astra International Jl. Gaya Motor Raya Nomor 8 Sunter II Unit Ground Floor Tanjung Priok Jakarta Utara 14330",
    "areaManager": "Rahmat Widodo",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Rani Ismawati",
    "storeCode": "0583",
    "storeName": "TIPAR CAKUNG",
    "originalStoreName": "TIPAR CAKUNG",
    "address": "Jl. Tipar Cakung No.7, RT.1/RW.3, Sukapura, Kec. Cilincing,  Jakarta Utara Jakarta",
    "areaManager": "Abdul Wahed",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Rani Ismawati",
    "storeCode": "0573",
    "storeName": "DELI KOJA",
    "originalStoreName": "DELI KOJA",
    "address": "Jl. Deli No. 13, RT 011/RW 007 Kel. Koja, Kec. Koja, Jakarta Utara, Jakarta",
    "areaManager": "Retno",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Rani Ismawati",
    "storeCode": "0615",
    "storeName": "PLUMPANG SEMPER",
    "originalStoreName": "PLUMPANG SEMPER",
    "address": "Jl. Plumpang Semper No 16, RT.007/RW.012Tugu Utara, Kec. Koja, Jakarta Utara",
    "areaManager": "Retno",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Rani Ismawati",
    "storeCode": "0606",
    "storeName": "WARAKAS",
    "originalStoreName": "WARAKAS",
    "address": "Jl. Warakas Raya No.9A RT 001 RW 004 Warakas, Kec. Tanjung Priok Jakarta Utara, Jakarta",
    "areaManager": "Retno",
    "regionalManager": "Natasha"
  },
  {
    "bestieName": "Rully Alfandi",
    "storeCode": "0270",
    "storeName": "STASIUN MANGGARAI",
    "originalStoreName": "STASIUN MANGGARAI",
    "address": "Jl. Manggarai Utara, RW. 1, Manggarai, Kec. Tebet, Kota Jakarta Selatan, Jakarta Pusat, Jakarta, DKI Jakarta, 12850",
    "areaManager": "Taufiq Qurohman",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Rully Alfandi",
    "storeCode": "0421",
    "storeName": "TCC BATAVIA",
    "originalStoreName": "TCC BATAVIA",
    "address": "Jl. K.H. Mas Mansyur No.Kav. 126, RT.9/RW.3 Karet Tengsin Tanah Abang, Kota Jakarta Pusat",
    "areaManager": "Ardianto Prayogo",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Rully Alfandi",
    "storeCode": "0281",
    "storeName": "STASIUN BOGOR",
    "originalStoreName": "STASIUN BOGOR",
    "address": "Jl. Nyi Raja Permas No. 3, RT. 04/RW. 06, Cibogor, Kecamatan Bogor Tengah, Kota Bogor, Bogor, Jawa Barat 16124",
    "areaManager": "Yudi Lesmana",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Rully Alfandi",
    "storeCode": "0327",
    "storeName": "STASIUN PONDOK RANJI",
    "originalStoreName": "STASIUN PONDOK RANJI",
    "address": "Emplasemen Stasiun Pondok Ranji, Jl. W.R. Supratman RT.04/RW.02,  Kel. Pondok Ranji, Kec. Ciputat Timur, Tangerang Selatan",
    "areaManager": "Adjie Arulan Isnain",
    "regionalManager": "Bop Yacobis Yoseph"
  },
  {
    "bestieName": "Rully Alfandi",
    "storeCode": "0071",
    "storeName": "ATRIA (SUDIRMAN)",
    "originalStoreName": "ATRIA (SUDIRMAN)",
    "address": "Atria Sudirman, Jl Jend Sudirman Kav 3-4 Jakarta Selatan",
    "areaManager": "Ardianto Prayogo",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Rully Alfandi",
    "storeCode": "0221",
    "storeName": "BLORA",
    "originalStoreName": "BLORA",
    "address": "Jl. Blora 38 Menteng, Unit Lantai Dasar, Menteng, 10310, Jakarta Pusat",
    "areaManager": "Rahmat Nopriansyah",
    "regionalManager": "Ceacillia Rica Ekawati"
  },
  {
    "bestieName": "Rully Alfandi",
    "storeCode": "0129",
    "storeName": "RDTX TOWER (KUNINGAN)",
    "originalStoreName": "RDTX TOWER (KUNINGAN)",
    "address": "RDTX Tower Basemant Jl. Prof.Dr.Satrio KAv E IV No.6 Mega Kuningan Jakarta 12950",
    "areaManager": "Ahid",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Rully Alfandi",
    "storeCode": "0260",
    "storeName": "RDTX PLACE (SATRIO)",
    "originalStoreName": "RDTX PLACE (SATRIO)",
    "address": "Jl. Prof. Dr. Satrio No. 3, Karet Kuningan Kec. Setiabudi Jakarta Selatan Jakarta Selatan 12940",
    "areaManager": "Ahid",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Rully Alfandi",
    "storeCode": "0102",
    "storeName": "STANDARD CHARTERED (SATRIO)",
    "originalStoreName": "STANDARD CHARTERED (SATRIO)",
    "address": "Jl. Prof.Dr Satrio No 164 karet Semanggi Jakarta Selatan 12930",
    "areaManager": "Ahid",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Rully Alfandi",
    "storeCode": "0115",
    "storeName": "LAPANGAN ROOS",
    "originalStoreName": "LAPANGAN ROOS",
    "address": "Jl. Lapangan Roos Raya No.36F Blok A Persil I Rt 001/Rw 01 Kelurahan Tebet Timur Kecamatan Tebet Jakarta Selatan",
    "areaManager": "Ikhwan Nurfalah",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Rully Alfandi",
    "storeCode": "0343",
    "storeName": "ELECTRONIC CITY TEBET",
    "originalStoreName": "ELECTRONIC CITY TEBET",
    "address": "Jl. Tebet Raya No. 29 RT001/RW.002 Kel. Tebet Timur, Tebet, Jakarta Selatan 12820",
    "areaManager": "Ikhwan Nurfalah",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Rully Alfandi",
    "storeCode": "0346",
    "storeName": "TEBET BARAT",
    "originalStoreName": "TEBET BARAT",
    "address": "Jl. Tebet Barat VIII No.18, RT.1/RW.4, Tebet Barat, Kec. Tebet, Jakarta Selatan 12810",
    "areaManager": "Ikhwan Nurfalah",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Rully Alfandi",
    "storeCode": "0497",
    "storeName": "TEBET TIMUR DALAM RAYA",
    "originalStoreName": "TEBET TIMUR DALAM RAYA",
    "address": "Jl. Tebet Timur Dalam Raya No.79 Tebet Timur Tebet Timur Kec. Tebet, Jakarta Selatan Jakarta",
    "areaManager": "Ikhwan Nurfalah",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Rully Alfandi",
    "storeCode": "0530",
    "storeName": "MTHUB TEBET",
    "originalStoreName": "MTHUB TEBET",
    "address": "MT Haryono St Unit A1 Jl. H Kavling No.30  Tebet Timur, Kec. Tebet,  Jakarta Selatan",
    "areaManager": "Ikhwan Nurfalah",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Rully Alfandi",
    "storeCode": "0180",
    "storeName": "TULIP KALIBATA CITY APARTEMEN",
    "originalStoreName": "TULIP KALIBATA CITY APARTEMEN",
    "address": "Jl. Kalibata Raya Tower Tulip, Unit T-SH 06, Pancoran Jakarta Selatan 12750",
    "areaManager": "Diki Effendi",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Rully Alfandi",
    "storeCode": "0106",
    "storeName": "GAHARU KALIBATA CITY APARTEMEN",
    "originalStoreName": "GAHARU KALIBATA CITY APARTEMEN",
    "address": "Apartemen Kalibata City Tower Gaharu unit AT.G CT.G1 Jl. Kalibata Raya No.1 Rawajati Pancoran Jakarta Selatan 12750",
    "areaManager": "Diki Effendi",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Rully Alfandi",
    "storeCode": "0278",
    "storeName": "SEMERU BOGOR",
    "originalStoreName": "SEMERU BOGOR",
    "address": "Jl. Dr. Sumeru No. 54, Kel. Menteng, Kec. Bogor Barat, Bogor",
    "areaManager": "Yudi Lesmana",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Rully Alfandi",
    "storeCode": "0275",
    "storeName": "SUDIRMAN BOGOR",
    "originalStoreName": "SUDIRMAN BOGOR",
    "address": "Jl. Jendral Sudirman No. 22, Kel. Sempur, Kec. Bogor Tengah, Bogor",
    "areaManager": "Yudi Lesmana",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Rully Alfandi",
    "storeCode": "0105",
    "storeName": "MALL SEASON CITY",
    "originalStoreName": "MALL SEASON CITY",
    "address": "Mall Season city gerbang utara",
    "areaManager": "Kurnia Romadhoni",
    "regionalManager": "Muhammad Esa Mulya Nugraha"
  },
  {
    "bestieName": "Rully Alfandi",
    "storeCode": "0164",
    "storeName": "JUANDA",
    "originalStoreName": "JUANDA",
    "address": "Jalan Pintu Air Raya No. 1 Raffles Square Lantai Dasar Blok B4 & B5, Sawah Besar Jakarta Pusat 10710",
    "areaManager": "Irmawati",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Rully Alfandi",
    "storeCode": "0179",
    "storeName": "SLIPI APARTEMEN",
    "originalStoreName": "SLIPI APARTEMEN",
    "address": "Apartemen Slipi Tower II Jl. Letjend S. Parman Kav. 22-24, Lantai Dasar Unit Toko 3, Palmerah Jakarta Barat 11410",
    "areaManager": "Abdul Khair",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Rully Alfandi",
    "storeCode": "0317",
    "storeName": "SATRIO TOWER (KUNINGAN)",
    "originalStoreName": "SATRIO TOWER (KUNINGAN)",
    "address": "Satrio Tower, Lt. B3-01, Jl. Prof. Dr. Satrio Kav. C4 , Kuningan, Jakarta Selatan 12950",
    "areaManager": "Ahid",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Rully Alfandi",
    "storeCode": "0065",
    "storeName": "MENARA BATAVIA (MAS MANSYUR)",
    "originalStoreName": "MENARA BATAVIA (MAS MANSYUR)",
    "address": "Kh.Mas Mansyur Kav.126",
    "areaManager": "Ardianto Prayogo",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Rully Alfandi",
    "storeCode": "0134",
    "storeName": "WISMA GKBI (SUDIRMAN)",
    "originalStoreName": "WISMA GKBI (SUDIRMAN)",
    "address": "Jl. Jend. Sudirman No.28, RT.14/RW.1 Bendungan Hilir, Tanah Abang Jakarta Pusat 10210",
    "areaManager": "Ardianto Prayogo",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Rully Alfandi",
    "storeCode": "0173",
    "storeName": "MALL LOTTE SHOPPING AVENUE",
    "originalStoreName": "MALL LOTTE SHOPPING AVENUE",
    "address": "Jl. Prof. Dr. Satrio Kav. 3-5 Lantai B1 - 01 Setiabudi Jakarta Selatan 12940",
    "areaManager": "Ahid",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Rully Alfandi",
    "storeCode": "0198",
    "storeName": "CIPUTRA WORLD 2 (SATRIO)",
    "originalStoreName": "CIPUTRA WORLD 2 (SATRIO)",
    "address": "Orchard Tower Jl. Prof DR Satrio kav. 11 Unit GF - 01.02 on Ground Floor Karet Semanggi Setiabudi  Jakarta 12940",
    "areaManager": "Ahid",
    "regionalManager": "Bryan Charles Rondonuwu"
  },
  {
    "bestieName": "Rully Alfandi",
    "storeCode": "0627",
    "storeName": "SPBU PERTAMINA BOJONG GEDE",
    "originalStoreName": "SPBU PERTAMINA BOJONG GEDE",
    "address": "JI. Raya Bojong Gede, BojonggedeKec. Bojonggede, Bogor Jawa Barat",
    "areaManager": "Yudi Lesmana",
    "regionalManager": "Yohanes Supriyanto"
  },
  {
    "bestieName": "Seftiana Putri Rahmawati",
    "storeCode": "0235",
    "storeName": "BALAP SEPEDA",
    "originalStoreName": "BALAP SEPEDA",
    "address": "Gedung OBE (Lois Jeans), Jl. Balap Sepeda No. 6B Rawamangun, Pulo Gadung, 13220, Jakarta Timur",
    "areaManager": "Reza Fitriadi",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Seftiana Putri Rahmawati",
    "storeCode": "0162",
    "storeName": "GADING ICON (PULO GADUNG)",
    "originalStoreName": "GADING ICON (PULO GADUNG)",
    "address": "The Oak Apartment Jl. Perintis Kemerdekaan Komp Pertokoan Pulo Mas Blok VIII Unit No. 10 Ruko Tower B, Pulo Gadung Jakarta Timur 13260",
    "areaManager": "Dede Ma'rip",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Seftiana Putri Rahmawati",
    "storeCode": "0176",
    "storeName": "THE KENSINGTON ROYAL (KELAPA G",
    "originalStoreName": "THE KENSINGTON ROYAL (KELAPA G",
    "address": "Jl. Boulevard Kelapa Gading, Unit Retail 1 – GF, Kelapa Gading Jakarta Utara 14240",
    "areaManager": "Abdul Wahed",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Seftiana Putri Rahmawati",
    "storeCode": "0503",
    "storeName": "KELAPA GADING BOULEVARD TIMUR",
    "originalStoreName": "KELAPA GADING BOULEVARD TIMUR",
    "address": "Jl. Boulevard Raya Kel No.10-11 Blok J4 Kelapa Gading Timur, Kec. Kelapa Gading Jakarta Utara, Jakarta",
    "areaManager": "Abdul Wahed",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Seftiana Putri Rahmawati",
    "storeCode": "0392",
    "storeName": "BOULEVARD KELAPA GADING 2",
    "originalStoreName": "BOULEVARD KELAPA GADING 2",
    "address": "Jl. Boulevard Raya No.16 11, RT.11/RW.18 Klp. Gading Jakarta Utara Jakarta",
    "areaManager": "Abdul Wahed",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Seftiana Putri Rahmawati",
    "storeCode": "0004",
    "storeName": "KELAPA GADING BOULEVARD",
    "originalStoreName": "KELAPA GADING BOULEVARD",
    "address": "Jln. Boulevard Barat Blok XC No.7 Kelapa gading, Jakarta Utara",
    "areaManager": "Abdul Wahed",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Seftiana Putri Rahmawati",
    "storeCode": "0061",
    "storeName": "THE SUMMIT (KELAPA GADING)",
    "originalStoreName": "THE SUMMIT (KELAPA GADING)",
    "address": "Jln.Boulevard Sentra Kelapa Gading Unit 9-10 Mkg 3,Jakarta Utara",
    "areaManager": "Abdul Wahed",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Seftiana Putri Rahmawati",
    "storeCode": "0110",
    "storeName": "GADING NIAS 2 (KELAPA GADING)",
    "originalStoreName": "GADING NIAS 2 (KELAPA GADING)",
    "address": "Apartemen Gading Nias Residence Tower Alamanda Unit A/GF/01 Jl. Pegangsaan 2 No. 3 Kelapa gading",
    "areaManager": "Dede Ma'rip",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Seftiana Putri Rahmawati",
    "storeCode": "0044",
    "storeName": "GADING NIAS 1 (KELAPA GADING)",
    "originalStoreName": "GADING NIAS 1 (KELAPA GADING)",
    "address": "Jl. Pegangsaan Ii No. 3, Kelapa Gading, Jakarta Utara 14250",
    "areaManager": "Dede Ma'rip",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Seftiana Putri Rahmawati",
    "storeCode": "0542",
    "storeName": "HYBRIDA KELAPA GADING",
    "originalStoreName": "HYBRIDA KELAPA GADING",
    "address": "Jl. Raya Kelapa Hybrida, Blok RA3, No. 16-17,RT.8/RW.12, Kelapa Gading Baru, Kec. Klp.Gading, Jakarta Utara, Jakarta, 14250",
    "areaManager": "Abdul Wahed",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Seftiana Putri Rahmawati",
    "storeCode": "0144",
    "storeName": "GADING RIVER VIEW (KELAPA GADI",
    "originalStoreName": "GADING RIVER VIEW (KELAPA GADI",
    "address": "Jl. Raya Bukit Gading Boulevard, Tower Miami Bay Unit GF MBK 01 – GF, RT 018 RW 008 Kelapa Gading, Jakarta Utara 14240",
    "areaManager": "Abdul Wahed",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Seftiana Putri Rahmawati",
    "storeCode": "0439",
    "storeName": "MOI KELAPA GADING 2",
    "originalStoreName": "MOI KELAPA GADING 2",
    "address": "Kelapa Gading Square Blok F No. D5A & D5B Kelapa Gading Barat, Kelapa Gading Jakarta Utara",
    "areaManager": "Abdul Wahed",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Seftiana Putri Rahmawati",
    "storeCode": "0475",
    "storeName": "MOI KELAPA GADING",
    "originalStoreName": "MOI KELAPA GADING",
    "address": "Ruko Italian B60-61, Mall Of Indonesia, RT.18/RW.8, W Kelapa Gading, Jakarta Utara",
    "areaManager": "Abdul Wahed",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Seftiana Putri Rahmawati",
    "storeCode": "0536",
    "storeName": "BOULEVARD LA",
    "originalStoreName": "BOULEVARD LA",
    "address": "Jalan Raya Boulevard Blok LA 6 No.10-11, RT.15/RW.11, Klp. Gading Timur, Kec. Kelapa Gading, Jakarta Utara 14240",
    "areaManager": "Abdul Wahed",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Seftiana Putri Rahmawati",
    "storeCode": "0248",
    "storeName": "SAYAP MAS UTAMA",
    "originalStoreName": "SAYAP MAS UTAMA",
    "address": "PT Sayap Mas Utama (SMU2)Jalan Tipar Cakung Kav. F5-7, Lobby Utama Cakung 13910 Jakarta Timur",
    "areaManager": "Dede Ma'rip",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Seftiana Putri Rahmawati",
    "storeCode": "0332",
    "storeName": "SEDAYU CITY",
    "originalStoreName": "SEDAYU CITY",
    "address": "Rukan Boulevard Raya Blok B No. 039 dan 050, Sedayu City,  Kel. Cakung Timur, Kec. Cakung, Jakarta Timur",
    "areaManager": "Dede Ma'rip",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Seftiana Putri Rahmawati",
    "storeCode": "0282",
    "storeName": "STASIUN GONDANGDIA",
    "originalStoreName": "STASIUN GONDANGDIA",
    "address": "St. Gondangdia Pintu Selatan, Kebon Sirih, Kecamatan Menteng, Jakarta pusat 10340",
    "areaManager": "Rahmat Nopriansyah",
    "regionalManager": "Ceacillia Rica Ekawati"
  },
  {
    "bestieName": "Seftiana Putri Rahmawati",
    "storeCode": "0286",
    "storeName": "STASIUN KOTA",
    "originalStoreName": "STASIUN KOTA",
    "address": "Stasiun Kota, Jl. Lada, Pinangsia, Kecamatan Taman Sari, Jakarta Barat 11110",
    "areaManager": "Poltak Boy Martins Ramayanto Siburian",
    "regionalManager": "Muhammad Esa Mulya Nugraha"
  },
  {
    "bestieName": "Seftiana Putri Rahmawati",
    "storeCode": "0028",
    "storeName": "MANGGA BESAR",
    "originalStoreName": "MANGGA BESAR",
    "address": "Jln. Mangga Besar Raya No.90 B Kel.Mangga Besar. Kec . Taman Sari 11180",
    "areaManager": "Poltak Boy Martins Ramayanto Siburian",
    "regionalManager": "Muhammad Esa Mulya Nugraha"
  },
  {
    "bestieName": "Seftiana Putri Rahmawati",
    "storeCode": "0355",
    "storeName": "ADM SUNTER VLC",
    "originalStoreName": "ADM SUNTER VLC",
    "address": "PT Astra Daihatsu Motor - VLC Jl. Danau Sunter Selatan, Sunter Jaya, Tj. Priok, Jakarta Utara",
    "areaManager": "Rahmat Widodo",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Seftiana Putri Rahmawati",
    "storeCode": "0533",
    "storeName": "DANAU INDAH RAYA",
    "originalStoreName": "DANAU INDAH RAYA",
    "address": "Jl. Danau Indah Raya blok C2 No.8 Kel. Sunter Agung, Kec. Tanjung Priok, Jakarta Utara",
    "areaManager": "Nuryaman",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Seftiana Putri Rahmawati",
    "storeCode": "0440",
    "storeName": "KRAMAT JAYA RAYA",
    "originalStoreName": "KRAMAT JAYA RAYA",
    "address": "Jl. Kramat Jaya Raya No.6, RT.9/RW.7, Tugu Utara Kec. Koja, Jakarta Utara",
    "areaManager": "Dede Ma'rip",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Seftiana Putri Rahmawati",
    "storeCode": "0504",
    "storeName": "SEMANGKA KOJA",
    "originalStoreName": "SEMANGKA KOJA",
    "address": "Jl. Semangka No.32 RT 001 RW 010, Lagoa, Koja, Jakarta Utara, Jakarta",
    "areaManager": "Dede Ma'rip",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Seftiana Putri Rahmawati",
    "storeCode": "0256",
    "storeName": "PELINDO TOWER (TJ PRIOK)",
    "originalStoreName": "PELINDO TOWER (TJ PRIOK)",
    "address": "Maritime Tower, Unit GF-10. Jl Yos Sudarso No.9 Kec. Koja, Jakarta Utara, 14230",
    "areaManager": "Dede Ma'rip",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Seftiana Putri Rahmawati",
    "storeCode": "0516",
    "storeName": "BUGIS RAYA",
    "originalStoreName": "BUGIS RAYA",
    "address": "Jl. Bugis Raya No. 122, RT 005 RW 001 Kel. Kebon Bawang, Kec. Tj.Priok, Jakarta Utara Jakarta",
    "areaManager": "Dede Ma'rip",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Seftiana Putri Rahmawati",
    "storeCode": "0366",
    "storeName": "GADING MEDITERANIA",
    "originalStoreName": "GADING MEDITERANIA",
    "address": "Apartemen Gading Mediterania Tower A Kelapa Gading Jakarta Utara, DKI Jakarta",
    "areaManager": "Abdul Wahed",
    "regionalManager": "Natasha A Putri Christiani"
  },
  {
    "bestieName": "Tia Fitri",
    "storeCode": "0390",
    "storeName": "BINTARA RAYA BEKASI",
    "originalStoreName": "BINTARA RAYA BEKASI",
    "address": "Jl. Bintara Ruko Bintara Raya No.11 blok 11 G RT.004/RW.019, Jakasampurna, Bekasi Barat Jawa Barat",
    "areaManager": "Muhamad Angkih Maulana",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Tia Fitri",
    "storeCode": "0462",
    "storeName": "DR RATNA BEKASI",
    "originalStoreName": "DR RATNA BEKASI",
    "address": "Jl. Dr. Ratna No.80A, RT.002/RW.001 Jatibening, Kec. Pd. Gede, Kota Bekasi Jawa Barat",
    "areaManager": "Rheza Fakhrian Sampurno",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Tia Fitri",
    "storeCode": "0375",
    "storeName": "SUMMARECON BEKASI",
    "originalStoreName": "SUMMARECON BEKASI",
    "address": "Summarecom Mall Bekasi BF-IC20, LANTAI BASEMENT - SMB Sentra Summarecon Bekasi, Jl. Boulevard Ahmad Yani, Marga Mulya, Bekasi Utara, Bekasi",
    "areaManager": "Muhamad Angkih Maulana",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Tia Fitri",
    "storeCode": "0413",
    "storeName": "RA KARTINI BEKASI",
    "originalStoreName": "RA KARTINI BEKASI",
    "address": "Jl. RA Kartini, RT.004/RW.003, Margahayu Bekasi Timur, Bekasi Jawa Barat",
    "areaManager": "Indah Sari Safitry",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Tia Fitri",
    "storeCode": "0425",
    "storeName": "TAMAN GALAXY",
    "originalStoreName": "TAMAN GALAXY",
    "address": "Jl. Taman Galaxy Raya No.7 RT.001/RW.011 Jaka Setia, Kec. Bekasi Selatan, Bekasi",
    "areaManager": "Indah Sari Safitry",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Tia Fitri",
    "storeCode": "0257",
    "storeName": "GRAND GALAXY",
    "originalStoreName": "GRAND GALAXY",
    "address": "Grand Galaxy City, Jl. Grand Galaxy Boulevard, Ruko no. 598 & 590, RT.002/RW.019, Jakasetia, Kec. Bekasi Selatan, Kota Bekasi, Jawa barat 17147",
    "areaManager": "Rheza Fakhrian Sampurno",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Tia Fitri",
    "storeCode": "0426",
    "storeName": "JATIMULYA",
    "originalStoreName": "JATIMULYA",
    "address": "Ruko Rafflesia, Jl. Raya Jatimulya No.13, Jatimulya Kec. Tambun Kab. Bekasi Jawa Barat",
    "areaManager": "Rheza Fakhrian Sampurno",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Tia Fitri",
    "storeCode": "0427",
    "storeName": "GRAND WISATA",
    "originalStoreName": "GRAND WISATA",
    "address": "Ruko, Jl. Festive Garden Jl. Grand Wisata No.83 Lambangsari, Kec. Tambun Sel, Kab. Bekasi Jawa Barat",
    "areaManager": "Rheza Fakhrian Sampurno",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Tia Fitri",
    "storeCode": "0454",
    "storeName": "PEKAYON RAYA",
    "originalStoreName": "PEKAYON RAYA",
    "address": "Jl. Raya Pekayon No.02, RT.007/RW.006, Pekayon Jaya, Kec. Bekasi Sel., Kota Bks, Jawa Barat 17148",
    "areaManager": "Rheza Fakhrian Sampurno",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Tia Fitri",
    "storeCode": "0485",
    "storeName": "DUTA HARAPAN",
    "originalStoreName": "DUTA HARAPAN",
    "address": "Jl. Duta Boulevard Barat, Kav Blok E 43 Harapan Baru, Kec. Bekasi Utara, Bekasi Jawa Barat",
    "areaManager": "Indah Sari Safitry",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Tia Fitri",
    "storeCode": "0233",
    "storeName": "HARAPAN INDAH",
    "originalStoreName": "HARAPAN INDAH",
    "address": "Harapan Indah, Blok B8 No. 45-46, Medan Satria, 17131, Bekasi",
    "areaManager": "Muhamad Angkih Maulana",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Tia Fitri",
    "storeCode": "0521",
    "storeName": "KARANG SATRIA",
    "originalStoreName": "KARANG SATRIA",
    "address": "Jl. Karang Satria Ruko No.15G-15H, Kel. Duren Jaya, Kec. Bekasi Timur, Bekasi Jawa Barat",
    "areaManager": "Indah Sari Safitry",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Tia Fitri",
    "storeCode": "0562",
    "storeName": "KARANG SATRIA 2",
    "originalStoreName": "KARANG SATRIA 2",
    "address": "Jl. Karang Satria, RT 1/RW 2, Karangsatria, Kec. Tambun Utara, Kab. Bekasi - Jawa Barat",
    "areaManager": "Indah Sari Safitry",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Tia Fitri",
    "storeCode": "0535",
    "storeName": "JUANDA BEKASI",
    "originalStoreName": "JUANDA BEKASI",
    "address": "Jl. Insinyur H. Juanda No.78,  Margahayu, Kec. Bekasi Timur,  Bekasi - Jawa Barat",
    "areaManager": "Muhamad Angkih Maulana",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Tia Fitri",
    "storeCode": "0476",
    "storeName": "NUSANTARA RAYA PERUMNAS",
    "originalStoreName": "NUSANTARA RAYA PERUMNAS",
    "address": "Jl. Nusantara Raya No.26, Aren Jaya Kec. Bekasi Timur, Kota Bekasi Jawa Barat",
    "areaManager": "Indah Sari Safitry",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Tia Fitri",
    "storeCode": "0320",
    "storeName": "JATI ASIH",
    "originalStoreName": "JATI ASIH",
    "address": "Jl. Wibawa Mukti II No.37B RT. 003 RW 005, Kel. Jati Asih, Kec. Jati Asih, Bekasi",
    "areaManager": "Rheza Fakhrian Sampurno",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Tia Fitri",
    "storeCode": "0420",
    "storeName": "METLAND UJUNG MENTENG",
    "originalStoreName": "METLAND UJUNG MENTENG",
    "address": "Ruko Collin No.16 Meison de Wisteria Jl. Hamengkubuono XI, Ujung Menteng, Cakung, Kota Jakarta Timur",
    "areaManager": "Muhamad Angkih Maulana",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Tia Fitri",
    "storeCode": "0457",
    "storeName": "MANGUNJAYA TAMBUN",
    "originalStoreName": "MANGUNJAYA TAMBUN",
    "address": "Jl. Raya Mangunjaya RT 002/ RW 002, mangunjaya, Tambun selatan, Bekasi, Jawa Barat",
    "areaManager": "Indah Sari Safitry",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Tia Fitri",
    "storeCode": "0205",
    "storeName": "MARRAKASH SQUARE PONDOK UNGU",
    "originalStoreName": "MARRAKASH SQUARE PONDOK UNGU",
    "address": "Jl. Marrakash Square Blok B5 No. 5&6, Kelurahan Bahagia, Kecamatan Babelan, Bekasi 17610",
    "areaManager": "Muhamad Angkih Maulana",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Tia Fitri",
    "storeCode": "0561",
    "storeName": "JATIKRAMAT RAYA",
    "originalStoreName": "JATIKRAMAT RAYA",
    "address": "Jl. Raya Jatikramat No.183,RT.004/RW.001 Jatikramat, Kec. Jatiasih,",
    "areaManager": "Rheza Fakhrian Sampurno",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Tia Fitri",
    "storeCode": "0488",
    "storeName": "PONDOK UNGU CANDRABAGA",
    "originalStoreName": "PONDOK UNGU CANDRABAGA",
    "address": "Ruko Candrabaga AP-9/70, Bahagia Kec. Babelan, Kabupaten Bekasi Jawa Barat",
    "areaManager": "Muhamad Angkih Maulana",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Tia Fitri",
    "storeCode": "0524",
    "storeName": "GOLDEN CITY",
    "originalStoreName": "GOLDEN CITY",
    "address": "Perum Golden City C2 No.16,  Teluk Pucung, Bekasi Utara, Bekasi - Jawa Barat",
    "areaManager": "Muhamad Angkih Maulana",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Tia Fitri",
    "storeCode": "0514",
    "storeName": "CAMAN RAYA",
    "originalStoreName": "CAMAN RAYA",
    "address": "Jl. Caman Raya Ruko No.88A-88B, RT 001 RW 003 Kel. Jatibening Baru,  Kec. Pondok Gede, Bekasi Jawa Barat",
    "areaManager": "Indah Sari Safitry",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Tia Fitri",
    "storeCode": "0461",
    "storeName": "PAS",
    "originalStoreName": "PAS",
    "address": "Jl. Komp. PT. Bakr, RT.001/RW.024 Pejuang,  Kecamatan Medan Satria, Bekasi Jawa Barat",
    "areaManager": "Muhamad Angkih Maulana",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Tia Fitri",
    "storeCode": "0312",
    "storeName": "KEMANG PRATAMA BEKASI",
    "originalStoreName": "KEMANG PRATAMA BEKASI",
    "address": "Ruko Kemang Pratama Blok/No Kav. AM-05 C, Kelurahan Bojong Rawalumbu, Kecamatan Rawalumbu, Bekasi, Jawa Barat",
    "areaManager": "Rheza Fakhrian Sampurno",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Tia Fitri",
    "storeCode": "0459",
    "storeName": "CUT MUTIA BEKASI",
    "originalStoreName": "CUT MUTIA BEKASI",
    "address": "Jl. Cut mutia Rt 03 / Rw 01, Sepanjang Jaya Kec.Raya Lumbu, Bekasi Jawa Barat",
    "areaManager": "Indah Sari Safitry",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Tia Fitri",
    "storeCode": "0620",
    "storeName": "KH MASUD TAMBUN",
    "originalStoreName": "KH MASUD TAMBUN",
    "address": "Jl. KH. Mas'ud RT 002 RW 005, Tridaya SaktiKec. Tambun Selatan, BekasiJawa Barat",
    "areaManager": "Indah",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Tia Fitri",
    "storeCode": "0638",
    "storeName": "BABELAN RAYA",
    "originalStoreName": "BABELAN RAYA",
    "address": "Jl. Raya Babelan No.23 RT 08/02, Babelan Kota Kec. Babelan, Kabupaten Bekasi Jawa Barat",
    "areaManager": "Angkih",
    "regionalManager": "Novendi Irmanto"
  },
  {
    "bestieName": "Yuyun Yuliyanti",
    "storeCode": "0103",
    "storeName": "LTC GLODOK",
    "originalStoreName": "LTC GLODOK",
    "address": "Jl. Hayam Wuruk No. 127, Jakarta GF 1 Lobby Hotel (Sisi Jalan Mangga Besar 1) Rt. 001 Rw. 06, MAngga Besar  Taman Sari Kota Jakarta Barat 11160",
    "areaManager": "Poltak Boy Martins Ramayanto Siburian",
    "regionalManager": "Muhammad Esa Mulya Nugraha"
  },
  {
    "bestieName": "Yuyun Yuliyanti",
    "storeCode": "0258",
    "storeName": "RAWA BELONG",
    "originalStoreName": "RAWA BELONG",
    "address": "Jl. Rawa Belong no.1 RT/RW 04/06, Kel. Sukabumi Utara, Kec. Kebon Jeruk, Jakarta Barat 11540",
    "areaManager": "Abdul Khair",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Yuyun Yuliyanti",
    "storeCode": "0107",
    "storeName": "MANGGA DUA SQUARE",
    "originalStoreName": "MANGGA DUA SQUARE",
    "address": "MAngga Dua Square (Gate 2) Jl. Gunung Sahari Raya No.1 Rt.0011 Rw.06 Pademangan Barat Jakarta Utara",
    "areaManager": "Poltak Boy Martins Ramayanto Siburian",
    "regionalManager": "Muhammad Esa Mulya Nugraha"
  },
  {
    "bestieName": "Yuyun Yuliyanti",
    "storeCode": "0145",
    "storeName": "ERAJAYA (BANDENGAN)",
    "originalStoreName": "ERAJAYA (BANDENGAN)",
    "address": "Kantor Pusat Erajaya Ground Floor, Jl Bandengan Selatann No. 20 Pekojan Tambora - Jakarta Barat",
    "areaManager": "Kurnia Romadhoni",
    "regionalManager": "Muhammad Esa Mulya Nugraha"
  },
  {
    "bestieName": "Yuyun Yuliyanti",
    "storeCode": "0104",
    "storeName": "BAYWALK (PLUIT)",
    "originalStoreName": "BAYWALK (PLUIT)",
    "address": "Baywalk mall lt. Ground Blok GC 19 SD 26+Outdoor Jl. Pluit Karang Ayu Blok B1 Utara Jakarta Utara",
    "areaManager": "Kurnia Romadhoni",
    "regionalManager": "Muhammad Esa Mulya Nugraha"
  },
  {
    "bestieName": "Yuyun Yuliyanti",
    "storeCode": "0560",
    "storeName": "KAPUK RAYA",
    "originalStoreName": "KAPUK RAYA",
    "address": "Jl.Kapuk Muara Raya RT.2/RW.3,Kamal Muara Kec. Penjaringan,Jakarta Utara Jakarta",
    "areaManager": "Kurnia Romadhoni",
    "regionalManager": "Muhammad Esa Mulya Nugraha"
  },
  {
    "bestieName": "Yuyun Yuliyanti",
    "storeCode": "0512",
    "storeName": "ELANG LAUT PIK",
    "originalStoreName": "ELANG LAUT PIK",
    "address": "Ruko Elang Laut Boulevard, Jl. Pantai Indah Selatan Blok C No. 26 & 27 Kamal Muara, Pejaringan Jakarta",
    "areaManager": "Kurnia Romadhoni",
    "regionalManager": "Muhammad Esa Mulya Nugraha"
  },
  {
    "bestieName": "Yuyun Yuliyanti",
    "storeCode": "0186",
    "storeName": "ASG TOWER (PIK)",
    "originalStoreName": "ASG TOWER (PIK)",
    "address": "Agung Sedayu Grup Office Tower Jl. Pantai Indah Kapuk Boulevard, Unit ASGO - P7 Area Parkir Penjaringan Jakarta Utara 14470",
    "areaManager": "Kurnia Romadhoni",
    "regionalManager": "Muhammad Esa Mulya Nugraha"
  },
  {
    "bestieName": "Yuyun Yuliyanti",
    "storeCode": "",
    "storeName": "PANTAI INDAH KAPUK",
    "originalStoreName": "PANTAI INDAH KAPUK",
    "address": "Jalan Pantai Indah Kapuk, Rukan Beach View Block A No.59, Pantai Indah Kapuk, Penjaringan, Jakarta.",
    "areaManager": "Kurnia Romadhoni",
    "regionalManager": "Muhammad Esa Mulya Nugraha"
  },
  {
    "bestieName": "Yuyun Yuliyanti",
    "storeCode": "0046",
    "storeName": "CBD PLUIT APARTEMEN",
    "originalStoreName": "CBD PLUIT APARTEMEN",
    "address": "Jl. Pluit Selatan Raya No. 1 Penjaringan. Jakarta Utara",
    "areaManager": "Kurnia Romadhoni",
    "regionalManager": "Muhammad Esa Mulya Nugraha"
  },
  {
    "bestieName": "Yuyun Yuliyanti",
    "storeCode": "0365",
    "storeName": "MUARA KARANG",
    "originalStoreName": "MUARA KARANG",
    "address": "Jl. Muara Karang No.193, Blok A 7 U Kav.4 Kel. Pluit, Kec. Penjaringan Jakarta Utara",
    "areaManager": "Kurnia Romadhoni",
    "regionalManager": "Muhammad Esa Mulya Nugraha"
  },
  {
    "bestieName": "Yuyun Yuliyanti",
    "storeCode": "0371",
    "storeName": "TELUK GONG",
    "originalStoreName": "TELUK GONG",
    "address": "Jl. Teluk Gong Raya RT.6/RW.8, Pejagalan, Kec. Penjaringan, Jakarta Utara",
    "areaManager": "Kurnia Romadhoni",
    "regionalManager": "Muhammad Esa Mulya Nugraha"
  },
  {
    "bestieName": "Yuyun Yuliyanti",
    "storeCode": "0447",
    "storeName": "RSUD CENGKARENG",
    "originalStoreName": "RSUD CENGKARENG",
    "address": "Jl. Gunung Pangrango No.16, Cengkareng Timur Cengkareng, Kota Jakarta Barat",
    "areaManager": "Muhamad Ismail",
    "regionalManager": "Kamaludin"
  },
  {
    "bestieName": "Yuyun Yuliyanti",
    "storeCode": "0444",
    "storeName": "CITY RESORT BOULEVARD",
    "originalStoreName": "CITY RESORT BOULEVARD",
    "address": "The City Resor Residence Rukan Miami D3-5 Jl. Boulevard Raya, Cengkareng, Jakarta Barat",
    "areaManager": "Muhamad Ismail",
    "regionalManager": "Kamaludin"
  },
  {
    "bestieName": "Yuyun Yuliyanti",
    "storeCode": "0352",
    "storeName": "TAMAN SURYA",
    "originalStoreName": "TAMAN SURYA",
    "address": "Jl. Taman Surya Indah II Blok C1 No.57, RT.005/015 Kel. Pegadungan, Kec. Kalideres, Jakarta Barat 11730",
    "areaManager": "Variz Nurhalifah",
    "regionalManager": "Kamaludin"
  },
  {
    "bestieName": "Yuyun Yuliyanti",
    "storeCode": "0493",
    "storeName": "SATU MARET",
    "originalStoreName": "SATU MARET",
    "address": "Jl. Satu Maret No.08 Pegadungan Kalideres, Jakarta Barat Jakarta",
    "areaManager": "Variz Nurhalifah",
    "regionalManager": "Kamaludin"
  },
  {
    "bestieName": "Yuyun Yuliyanti",
    "storeCode": "0486",
    "storeName": "CITRA GARDEN 8",
    "originalStoreName": "CITRA GARDEN 8",
    "address": "Citra 8, Ruko The Garden 2A J02/No.2-3,  Jl. Sunset Avenue, Pegadungan, Kalideres, Jakarta Barat",
    "areaManager": "Variz Nurhalifah",
    "regionalManager": "Kamaludin"
  },
  {
    "bestieName": "Yuyun Yuliyanti",
    "storeCode": "",
    "storeName": "FMD T3 DOM DEPATURE",
    "originalStoreName": "FMD T3 DOM DEPATURE",
    "address": "Bandara Soekarno – Hatta Terminal 3 keberangkatan Domestik lt.1, air side Ruang tunggu Penumpang",
    "areaManager": "Variz Nurhalifah",
    "regionalManager": "Kamaludin"
  },
  {
    "bestieName": "Yuyun Yuliyanti",
    "storeCode": "0130",
    "storeName": "T2D BANDARA SOEKARNO HATTA",
    "originalStoreName": "T2D BANDARA SOEKARNO HATTA",
    "address": "Bandara Soekarno – Hatta Terminal 2 D Lantai Departure – Unit FB B",
    "areaManager": "Variz Nurhalifah",
    "regionalManager": "Kamaludin"
  },
  {
    "bestieName": "Yuyun Yuliyanti",
    "storeCode": "0376",
    "storeName": "T3 WEST LOBBY BANDARA SOETTA",
    "originalStoreName": "T3 WEST LOBBY BANDARA SOETTA",
    "address": "Bandara Soekarno – Hatta Terminal 3 West Lobby",
    "areaManager": "Variz Nurhalifah",
    "regionalManager": "Kamaludin"
  },
  {
    "bestieName": "Yuyun Yuliyanti",
    "storeCode": "2121",
    "storeName": "SOEKARNO HATTA",
    "originalStoreName": "T2F BANDARA SOEKARNO HATTA",
    "address": "Bandara Soekarno – Hatta Terminal 2F keberangkatan internasional LCCT",
    "areaManager": "Variz Nurhalifah",
    "regionalManager": "Kamaludin"
  },
  {
    "bestieName": "Yuyun Yuliyanti",
    "storeCode": "0187",
    "storeName": "GOLD COAST (PIK)",
    "originalStoreName": "GOLD COAST (PIK)",
    "address": "Apartemen Gold Coast, Jl. Pantai Indah Utara 1 Unit Tower Atlantic, Penjaringan Jakarta Utara 14470",
    "areaManager": "Kurnia Romadhoni",
    "regionalManager": "Muhammad Esa Mulya Nugraha"
  },
  {
    "bestieName": "Yuyun Yuliyanti",
    "storeCode": "0294",
    "storeName": "CITRA 6",
    "originalStoreName": "CITRA 6",
    "address": "Komp. Perum Citra 6, Blok J5A No.15. Kelurahan Tegal Alur, Kecamatan Kalideres, Jakarta Barat",
    "areaManager": "Variz Nurhalifah",
    "regionalManager": "Kamaludin"
  },
  {
    "bestieName": "Yuyun Yuliyanti",
    "storeCode": "0474",
    "storeName": "CITRA GARDEN 2",
    "originalStoreName": "CITRA GARDEN 2",
    "address": "Jl. Komplek Perumahan Citra Garden 2 Blok G10 No, 1A,1B, 1C Pegadungan, Kalideres, Jakarta Barat",
    "areaManager": "Variz Nurhalifah",
    "regionalManager": "Kamaludin"
  },
  {
    "bestieName": "Yuyun Yuliyanti",
    "storeCode": "0305",
    "storeName": "GARUDA HO (TANGERANG)",
    "originalStoreName": "GARUDA HO (TANGERANG)",
    "address": "Garuda Sentra Operasi Lantai GF, Lobby area Soekarno-Hatta International Airport Jalan M1, RT.001/RW.010, Cengkareng, Tangerang-Banten",
    "areaManager": "Variz Nurhalifah",
    "regionalManager": "Kamaludin"
  },
  {
    "bestieName": "Yuyun Yuliyanti",
    "storeCode": "0391",
    "storeName": "DAAN MOGOT TGR",
    "originalStoreName": "DAAN MOGOT TGR",
    "address": "Jl. Daan Mogot 46 RT/RW 001/008, Sukaras,Tangerang -  Banten",
    "areaManager": "Ahmad Subhan Maulana",
    "regionalManager": "Suryadi"
  },
  {
    "bestieName": "Yuyun Yuliyanti",
    "storeCode": "0601",
    "storeName": "SAMANHUDI",
    "originalStoreName": "SAMANHUDI",
    "address": "Jl. H. Samanhudi No.63C RT 05 RW 05Pasar Baru, Kec. Sawah Besar, Jakarta Pusat",
    "areaManager": "Irmawati",
    "regionalManager": "Dedy Robertus"
  },
  {
    "bestieName": "Yuyun Yuliyanti",
    "storeCode": "0432",
    "storeName": "ADR TOWER",
    "originalStoreName": "ADR Tower",
    "address": "ADR Tower Retail Area - B1 Jl. Pantai Indah Kapuk Boulevard, RT.6/RW.2 Kamal Muara, Penjaringan Jakarta Utara",
    "areaManager": "Kurnia Romadhoni",
    "regionalManager": "Esa"
  },
  {
    "bestieName": "Yuyun Yuliyanti",
    "storeCode": "0635",
    "storeName": "MARDANI RAYA",
    "originalStoreName": "MARDANI RAYA",
    "address": "Jl. Mardani Raya No.31 RT.11/RW.9 Johar Baru Kec. Johar Baru, Jakarta Pusat",
    "areaManager": "Taufiq Qurohman",
    "regionalManager": "Bryan Charles Rondonuwu"
  }
];

// ============================================================================
// DURABLE STORAGE (INDEXEDDB + LOCALSTORAGE CACHE + BROADCASTCHANNEL)
// ============================================================================

type MasterStoresUpdateListener = (
  stores: MasterStore[],
  meta: MasterStoreMetadata | null
) => void;

let cachedMasterStores: MasterStore[] | null = null;
let cachedMasterStoresMeta: MasterStoreMetadata | null = null;
let cachedBestieOwnership: BestieStoreOwnership[] | null = null;

const masterStoresListeners = new Set<MasterStoresUpdateListener>();
let masterStoresBroadcastChannel: BroadcastChannel | null = null;
let crossTabListenersAttached = false;

export function normalizeStoreCode(code?: string | number | null): string {
  const cleaned = String(code ?? '').trim().toUpperCase();
  if (!cleaned) return '';
  if (/^\d{1,3}$/.test(cleaned)) {
    return cleaned.padStart(4, '0');
  }
  return cleaned;
}

function normalizeStoreNumber(val: unknown, fallback = 0): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const trimmed = val.trim().replace(',', '.');
    if (trimmed) {
      const parsed = Number(trimmed);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return fallback;
}

function normalizeMasterStoreRecord(raw: Partial<MasterStore>): MasterStore {
  const code = normalizeStoreCode(raw.code);
  const lat = normalizeStoreNumber(raw.lat ?? raw.latitude, 0);
  const lng = normalizeStoreNumber(raw.lng ?? raw.longitude, 0);
  const normalized: MasterStore = {
    code,
    name: String(raw.name ?? '').trim(),
    type: String(raw.type ?? '').trim(),
    city: String(raw.city ?? '').trim(),
    address: String(raw.address ?? '').trim(),
    lat,
    lng,
    latitude: lat,
    longitude: lng,
    email: String(raw.email ?? '').trim(),
    storePhone: String(raw.storePhone ?? '').trim(),
    storeHead: String(raw.storeHead ?? '').trim(),
    areaManager: String(raw.areaManager ?? '').trim(),
    areaManagerEmail: String(raw.areaManagerEmail ?? '').trim(),
    regionalManager: String(raw.regionalManager ?? '').trim(),
    regionalManagerEmail: String(raw.regionalManagerEmail ?? '').trim(),
  };
  if (raw.region !== undefined && String(raw.region).trim() !== '') {
    normalized.region = String(raw.region).trim();
  }
  return normalized;
}

function openMasterStoresIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      return reject(new Error('IndexedDB not supported'));
    }
    try {
      const req = indexedDB.open(MASTER_STORES_IDB_NAME, MASTER_STORES_IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(MASTER_STORES_IDB_STORE)) {
          db.createObjectStore(MASTER_STORES_IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IndexedDB open error'));
    } catch (err) {
      reject(err);
    }
  });
}

async function readMasterStoresKeysFromIdb(): Promise<{
  stores: MasterStore[] | null;
  meta: MasterStoreMetadata | null;
  bestie: BestieStoreOwnership[] | null;
}> {
  let db: IDBDatabase | null = null;
  try {
    db = await openMasterStoresIdb();
    const database = db;
    return await new Promise((resolve) => {
      try {
        const tx = database.transaction(MASTER_STORES_IDB_STORE, 'readonly');
        const store = tx.objectStore(MASTER_STORES_IDB_STORE);
        const storesReq = store.get(IDB_KEY_STORES);
        const metaReq = store.get(IDB_KEY_META);
        const bestieReq = store.get(IDB_KEY_BESTIE);

        let stores: MasterStore[] | null = null;
        let meta: MasterStoreMetadata | null = null;
        let bestie: BestieStoreOwnership[] | null = null;

        storesReq.onsuccess = () => {
          if (Array.isArray(storesReq.result) && storesReq.result.length > 0) {
            stores = storesReq.result;
          }
        };
        metaReq.onsuccess = () => {
          if (metaReq.result && typeof metaReq.result === 'object') {
            meta = metaReq.result as MasterStoreMetadata;
          }
        };
        bestieReq.onsuccess = () => {
          if (Array.isArray(bestieReq.result) && bestieReq.result.length > 0) {
            bestie = bestieReq.result;
          }
        };

        tx.oncomplete = () => {
          database.close();
          resolve({ stores, meta, bestie });
        };
        tx.onerror = () => {
          database.close();
          resolve({ stores: null, meta: null, bestie: null });
        };
        tx.onabort = () => {
          database.close();
          resolve({ stores: null, meta: null, bestie: null });
        };
      } catch {
        database.close();
        resolve({ stores: null, meta: null, bestie: null });
      }
    });
  } catch {
    if (db) {
      try {
        db.close();
      } catch {
        // ignore
      }
    }
    return { stores: null, meta: null, bestie: null };
  }
}

async function writeMasterStoresKeysToIdb(entries: Record<string, unknown>): Promise<boolean> {
  let db: IDBDatabase | null = null;
  try {
    db = await openMasterStoresIdb();
    const database = db;
    return await new Promise((resolve) => {
      try {
        const tx = database.transaction(MASTER_STORES_IDB_STORE, 'readwrite');
        const store = tx.objectStore(MASTER_STORES_IDB_STORE);
        for (const [key, value] of Object.entries(entries)) {
          store.put(value, key);
        }
        tx.oncomplete = () => {
          database.close();
          resolve(true);
        };
        tx.onerror = () => {
          database.close();
          resolve(false);
        };
        tx.onabort = () => {
          database.close();
          resolve(false);
        };
      } catch {
        database.close();
        resolve(false);
      }
    });
  } catch {
    if (db) {
      try {
        db.close();
      } catch {
        // ignore
      }
    }
    return false;
  }
}

async function removeMasterStoresKeysFromIdb(keys: string[]): Promise<void> {
  let db: IDBDatabase | null = null;
  try {
    db = await openMasterStoresIdb();
    const database = db;
    await new Promise<void>((resolve) => {
      try {
        const tx = database.transaction(MASTER_STORES_IDB_STORE, 'readwrite');
        const store = tx.objectStore(MASTER_STORES_IDB_STORE);
        for (const key of keys) {
          store.delete(key);
        }
        tx.oncomplete = () => {
          database.close();
          resolve();
        };
        tx.onerror = () => {
          database.close();
          resolve();
        };
      } catch {
        database.close();
        resolve();
      }
    });
  } catch {
    if (db) {
      try {
        db.close();
      } catch {
        // ignore
      }
    }
  }
}

function readLocalStorageStores(): MasterStore[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY_MASTER_STORES);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (e) {
    console.warn('Failed reading master stores from localStorage:', e);
  }
  return null;
}

function readLocalStorageMeta(): MasterStoreMetadata | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY_MASTER_STORES_META);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && typeof parsed.version === 'number') {
        return parsed as MasterStoreMetadata;
      }
    }
  } catch (e) {
    console.warn('Failed reading master stores metadata from localStorage:', e);
  }
  return null;
}

function writeLocalStorageMirror(stores: MasterStore[], meta: MasterStoreMetadata | null): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY_MASTER_STORES, JSON.stringify(stores));
  } catch (e) {
    console.warn('Master stores localStorage cache skipped (persisted in IndexedDB):', e);
  }
  if (meta) {
    try {
      localStorage.setItem(STORAGE_KEY_MASTER_STORES_META, JSON.stringify(meta));
    } catch (e) {
      console.warn('Master stores metadata localStorage cache skipped:', e);
    }
  }
}

function getBroadcastChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  if (!masterStoresBroadcastChannel) {
    try {
      masterStoresBroadcastChannel = new BroadcastChannel(MASTER_STORES_BROADCAST_CHANNEL);
    } catch {
      masterStoresBroadcastChannel = null;
    }
  }
  return masterStoresBroadcastChannel;
}

function emitMasterStoresListeners(stores: MasterStore[], meta: MasterStoreMetadata | null): void {
  masterStoresListeners.forEach((cb) => {
    try {
      cb(stores, meta);
    } catch (err) {
      console.warn('Master stores subscriber callback error:', err);
    }
  });
  if (typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
    try {
      window.dispatchEvent(
        new CustomEvent(MASTER_STORES_UPDATED_EVENT, {
          detail: { stores, meta },
        })
      );
    } catch {
      // ignore
    }
  }
}

export function broadcastMasterStoresUpdated(meta?: MasterStoreMetadata | null): void {
  const ch = getBroadcastChannel();
  if (!ch) return;
  try {
    ch.postMessage({
      type: 'MASTER_STORES_UPDATED',
      meta: meta ?? getMasterStoreMetadata(),
    });
  } catch {
    // ignore
  }
}

function ensureCrossTabListeners(): void {
  if (crossTabListenersAttached || typeof window === 'undefined') return;
  crossTabListenersAttached = true;

  const ch = getBroadcastChannel();
  if (ch) {
    ch.addEventListener('message', (evt: MessageEvent) => {
      if (evt.data && evt.data.type === 'MASTER_STORES_UPDATED') {
        void hydrateMasterStoresFromIdbInternal(false).then(({ stores, meta }) => {
          emitMasterStoresListeners(stores, meta);
        });
      }
    });
  }

  window.addEventListener('storage', (evt: StorageEvent) => {
    if (evt.key === STORAGE_KEY_MASTER_STORES || evt.key === STORAGE_KEY_MASTER_STORES_META) {
      const lsStores = readLocalStorageStores() || INITIAL_MASTER_STORES;
      const lsMeta = readLocalStorageMeta();
      cachedMasterStores = lsStores;
      cachedMasterStoresMeta = lsMeta;
      emitMasterStoresListeners(lsStores, lsMeta);
    }
  });
}

function buildNextMasterStoreMetadata(
  storesCount: number,
  prevMeta: MasterStoreMetadata | null,
  partialMeta?: Partial<MasterStoreMetadata>
): MasterStoreMetadata {
  const nowIso = new Date().toISOString();
  const explicitVersion =
    typeof partialMeta?.version === 'number' &&
    Number.isFinite(partialMeta.version) &&
    partialMeta.version > 0
      ? partialMeta.version
      : null;

  const version =
    explicitVersion !== null
      ? explicitVersion
      : Math.max(Date.now(), (prevMeta?.version || 0) + 1);

  return {
    version,
    updatedAt: partialMeta?.updatedAt || nowIso,
    updatedBy: partialMeta?.updatedBy || prevMeta?.updatedBy || 'Admin FMCU',
    sourceFilename: partialMeta?.sourceFilename ?? prevMeta?.sourceFilename,
    totalStores: partialMeta?.totalStores ?? storesCount,
    addedCount: partialMeta?.addedCount ?? 0,
    updatedCount: partialMeta?.updatedCount ?? 0,
    cloudSynced: partialMeta?.cloudSynced,
  };
}

// ============================================================================
// HELPER FUNCTIONS FOR MASTER STORES & BESTIE IN CHARGE (KEPEMILIKAN TOKO)
// ============================================================================

export function getMasterStores(): MasterStore[] {
  if (typeof window === 'undefined') return INITIAL_MASTER_STORES;
  if (cachedMasterStores && cachedMasterStores.length > 0) {
    return cachedMasterStores;
  }
  const lsStores = readLocalStorageStores();
  if (lsStores) {
    cachedMasterStores = lsStores;
    return lsStores;
  }
  return INITIAL_MASTER_STORES;
}

export function getMasterStoreMetadata(): MasterStoreMetadata | null {
  if (typeof window === 'undefined') return null;
  if (cachedMasterStoresMeta) return cachedMasterStoresMeta;
  const lsMeta = readLocalStorageMeta();
  if (lsMeta) {
    cachedMasterStoresMeta = lsMeta;
  }
  return lsMeta;
}

export function saveMasterStores(storesList: MasterStore[]): void {
  if (typeof window === 'undefined') return;
  const normalized = (storesList || []).map(normalizeMasterStoreRecord);
  const prevMeta = getMasterStoreMetadata();
  const nextMeta = buildNextMasterStoreMetadata(normalized.length, prevMeta, {
    totalStores: normalized.length,
  });

  cachedMasterStores = normalized;
  cachedMasterStoresMeta = nextMeta;

  writeLocalStorageMirror(normalized, nextMeta);
  void writeMasterStoresKeysToIdb({
    [IDB_KEY_STORES]: normalized,
    [IDB_KEY_META]: nextMeta,
  });

  ensureCrossTabListeners();
  emitMasterStoresListeners(normalized, nextMeta);
  broadcastMasterStoresUpdated(nextMeta);
}

export async function saveMasterStoresDurable(
  storesList: MasterStore[],
  meta?: Partial<MasterStoreMetadata>
): Promise<MasterStoreMetadata> {
  const normalized = (storesList || []).map(normalizeMasterStoreRecord);
  const prevMeta = getMasterStoreMetadata();
  const nextMeta = buildNextMasterStoreMetadata(normalized.length, prevMeta, meta);

  cachedMasterStores = normalized;
  cachedMasterStoresMeta = nextMeta;

  if (typeof window !== 'undefined') {
    await writeMasterStoresKeysToIdb({
      [IDB_KEY_STORES]: normalized,
      [IDB_KEY_META]: nextMeta,
    });
    writeLocalStorageMirror(normalized, nextMeta);
    ensureCrossTabListeners();
    emitMasterStoresListeners(normalized, nextMeta);
    broadcastMasterStoresUpdated(nextMeta);
  }

  return nextMeta;
}

async function hydrateMasterStoresFromIdbInternal(notifyOnChange: boolean): Promise<{
  stores: MasterStore[];
  meta: MasterStoreMetadata | null;
}> {
  if (typeof window === 'undefined') {
    return { stores: INITIAL_MASTER_STORES, meta: null };
  }

  const prevVersion = cachedMasterStoresMeta?.version ?? 0;
  const prevCount = cachedMasterStores?.length ?? 0;

  const [idbData, lsStores, lsMeta] = await Promise.all([
    readMasterStoresKeysFromIdb(),
    Promise.resolve(readLocalStorageStores()),
    Promise.resolve(readLocalStorageMeta()),
  ]);

  if (idbData.bestie && idbData.bestie.length > 0) {
    cachedBestieOwnership = idbData.bestie;
  }

  const idbVersion = idbData.meta?.version ?? 0;
  const lsVersion = lsMeta?.version ?? 0;

  let chosenStores: MasterStore[] = INITIAL_MASTER_STORES;
  let chosenMeta: MasterStoreMetadata | null = null;

  if (idbData.stores && idbData.stores.length > 0 && (idbVersion >= lsVersion || !lsStores)) {
    chosenStores = idbData.stores;
    chosenMeta = idbData.meta ?? lsMeta;
    writeLocalStorageMirror(chosenStores, chosenMeta);
  } else if (lsStores && lsStores.length > 0) {
    chosenStores = lsStores;
    chosenMeta = lsMeta;
    await writeMasterStoresKeysToIdb({
      [IDB_KEY_STORES]: chosenStores,
      ...(chosenMeta ? { [IDB_KEY_META]: chosenMeta } : {}),
    });
  } else {
    chosenStores = INITIAL_MASTER_STORES;
    chosenMeta = idbData.meta ?? lsMeta ?? null;
  }

  cachedMasterStores = chosenStores;
  cachedMasterStoresMeta = chosenMeta;

  const newVersion = chosenMeta?.version ?? 0;
  const changed =
    newVersion !== prevVersion ||
    chosenStores.length !== prevCount;

  if (notifyOnChange && changed) {
    emitMasterStoresListeners(chosenStores, chosenMeta);
  }

  return { stores: chosenStores, meta: chosenMeta };
}

export async function hydrateMasterStoresFromIdb(): Promise<{
  stores: MasterStore[];
  meta: MasterStoreMetadata | null;
}> {
  ensureCrossTabListeners();
  return hydrateMasterStoresFromIdbInternal(true);
}

export function subscribeMasterStoresUpdate(
  callback: (stores: MasterStore[], meta: MasterStoreMetadata | null) => void
): () => void {
  ensureCrossTabListeners();
  masterStoresListeners.add(callback);
  return () => {
    masterStoresListeners.delete(callback);
  };
}

export function resetMasterStoresToDefault(): MasterStore[] {
  cachedMasterStores = INITIAL_MASTER_STORES;
  cachedMasterStoresMeta = null;
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem(STORAGE_KEY_MASTER_STORES);
      localStorage.removeItem(STORAGE_KEY_MASTER_STORES_META);
    } catch {
      // ignore
    }
    void removeMasterStoresKeysFromIdb([IDB_KEY_STORES, IDB_KEY_META]);
    ensureCrossTabListeners();
    emitMasterStoresListeners(INITIAL_MASTER_STORES, null);
    broadcastMasterStoresUpdated(null);
  }
  return INITIAL_MASTER_STORES;
}

function parseCoordinateInput(
  raw: unknown,
  min: number,
  max: number,
  label: string
): { provided: boolean; valid: boolean; value: number | null; reason?: string } {
  if (raw === undefined || raw === null) {
    return { provided: false, valid: true, value: null };
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed || trimmed === '-' || trimmed.toUpperCase() === 'N/A') {
      return { provided: false, valid: true, value: null };
    }
    const num = Number(trimmed.replace(',', '.'));
    if (!Number.isFinite(num)) {
      return {
        provided: true,
        valid: false,
        value: null,
        reason: `${label} bukan angka valid ("${trimmed}")`,
      };
    }
    if (num < min || num > max) {
      return {
        provided: true,
        valid: false,
        value: null,
        reason: `${label} di luar rentang [${min}, ${max}]: ${num}`,
      };
    }
    return { provided: true, valid: true, value: num };
  }
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) {
      return {
        provided: true,
        valid: false,
        value: null,
        reason: `${label} bernilai NaN/Infinity`,
      };
    }
    if (raw < min || raw > max) {
      return {
        provided: true,
        valid: false,
        value: null,
        reason: `${label} di luar rentang [${min}, ${max}]: ${raw}`,
      };
    }
    return { provided: true, valid: true, value: raw };
  }
  return {
    provided: true,
    valid: false,
    value: null,
    reason: `${label} memiliki tipe data tidak valid`,
  };
}

function pickMergedStringField(incomingVal: unknown, existingVal?: string): string {
  if (incomingVal !== undefined && incomingVal !== null) {
    const trimmed = String(incomingVal).trim();
    if (trimmed !== '') return trimmed;
  }
  return existingVal !== undefined && existingVal !== null ? String(existingVal).trim() : '';
}

function areMasterStoresEqual(a: MasterStore, b: MasterStore): boolean {
  return (
    normalizeStoreCode(a.code) === normalizeStoreCode(b.code) &&
    a.name === b.name &&
    a.type === b.type &&
    a.city === b.city &&
    (a.region || '') === (b.region || '') &&
    a.address === b.address &&
    a.lat === b.lat &&
    a.lng === b.lng &&
    a.email === b.email &&
    a.storePhone === b.storePhone &&
    a.storeHead === b.storeHead &&
    a.areaManager === b.areaManager &&
    a.areaManagerEmail === b.areaManagerEmail &&
    a.regionalManager === b.regionalManager &&
    a.regionalManagerEmail === b.regionalManagerEmail
  );
}

/**
 * Merge or replace MasterStore list with incoming rows.
 * Preserves existing coordinates and non-empty fields when incoming cells are blank,
 * validates store code/name and numeric lat/lng bounds, and reports detailed counts.
 */
export function mergeMasterStores(
  existing: MasterStore[],
  incoming: Partial<MasterStore>[],
  mode: 'merge' | 'replace' = 'merge'
): MasterStoreMergeResult {
  const existingByCode = new Map<string, MasterStore>();
  for (const item of existing || []) {
    if (!item) continue;
    const norm = normalizeMasterStoreRecord(item);
    if (norm.code) {
      existingByCode.set(norm.code, norm);
    }
  }

  const resultMap = new Map<string, MasterStore>();
  if (mode === 'merge') {
    for (const [code, store] of existingByCode.entries()) {
      resultMap.set(code, { ...store });
    }
  }

  const outcomeByCode = new Map<string, 'added' | 'updated' | 'unchanged'>();
  const errors: string[] = [];
  let invalidCount = 0;

  (incoming || []).forEach((rawItem, idx) => {
    const rowLabel = `Baris ${idx + 1}`;
    if (!rawItem || typeof rawItem !== 'object') {
      invalidCount++;
      errors.push(`${rowLabel}: Data baris kosong atau tidak valid.`);
      return;
    }

    const code = normalizeStoreCode(rawItem.code);
    if (!code) {
      invalidCount++;
      errors.push(`${rowLabel}: Kode toko wajib diisi.`);
      return;
    }

    const baseStore = resultMap.get(code) ?? existingByCode.get(code) ?? null;
    const rawName = rawItem.name !== undefined && rawItem.name !== null ? String(rawItem.name).trim() : '';
    if (!rawName && !baseStore) {
      invalidCount++;
      errors.push(`${rowLabel} (${code}): Nama toko wajib diisi untuk toko baru.`);
      return;
    }

    const rawLat =
      rawItem.lat !== undefined && rawItem.lat !== null && String(rawItem.lat).trim() !== ''
        ? rawItem.lat
        : rawItem.latitude;
    const rawLng =
      rawItem.lng !== undefined && rawItem.lng !== null && String(rawItem.lng).trim() !== ''
        ? rawItem.lng
        : rawItem.longitude;

    const latCheck = parseCoordinateInput(rawLat, -90, 90, 'Latitude');
    if (!latCheck.valid) {
      invalidCount++;
      errors.push(`${rowLabel} (${code}): ${latCheck.reason}`);
      return;
    }

    const lngCheck = parseCoordinateInput(rawLng, -180, 180, 'Longitude');
    if (!lngCheck.valid) {
      invalidCount++;
      errors.push(`${rowLabel} (${code}): ${lngCheck.reason}`);
      return;
    }

    const resolvedLat =
      latCheck.provided && latCheck.value !== null
        ? latCheck.value === 0 && baseStore && baseStore.lat !== 0
          ? baseStore.lat
          : latCheck.value
        : baseStore
          ? baseStore.lat
          : 0;

    const resolvedLng =
      lngCheck.provided && lngCheck.value !== null
        ? lngCheck.value === 0 && baseStore && baseStore.lng !== 0
          ? baseStore.lng
          : lngCheck.value
        : baseStore
          ? baseStore.lng
          : 0;

    const merged: MasterStore = {
      code,
      name: pickMergedStringField(rawItem.name, baseStore?.name),
      type: pickMergedStringField(rawItem.type, baseStore?.type),
      city: pickMergedStringField(rawItem.city, baseStore?.city),
      address: pickMergedStringField(rawItem.address, baseStore?.address),
      lat: resolvedLat,
      lng: resolvedLng,
      latitude: resolvedLat,
      longitude: resolvedLng,
      email: pickMergedStringField(rawItem.email, baseStore?.email),
      storePhone: pickMergedStringField(rawItem.storePhone, baseStore?.storePhone),
      storeHead: pickMergedStringField(rawItem.storeHead, baseStore?.storeHead),
      areaManager: pickMergedStringField(rawItem.areaManager, baseStore?.areaManager),
      areaManagerEmail: pickMergedStringField(rawItem.areaManagerEmail, baseStore?.areaManagerEmail),
      regionalManager: pickMergedStringField(rawItem.regionalManager, baseStore?.regionalManager),
      regionalManagerEmail: pickMergedStringField(
        rawItem.regionalManagerEmail,
        baseStore?.regionalManagerEmail
      ),
    };

    const mergedRegion = pickMergedStringField(rawItem.region, baseStore?.region);
    if (mergedRegion) {
      merged.region = mergedRegion;
    }

    const origExisting = existingByCode.get(code);
    if (!origExisting) {
      outcomeByCode.set(code, 'added');
    } else if (areMasterStoresEqual(origExisting, merged)) {
      outcomeByCode.set(code, 'unchanged');
    } else {
      outcomeByCode.set(code, 'updated');
    }

    resultMap.set(code, merged);
  });

  let addedCount = 0;
  let updatedCount = 0;
  let unchangedCount = 0;
  for (const status of outcomeByCode.values()) {
    if (status === 'added') addedCount++;
    else if (status === 'updated') updatedCount++;
    else unchangedCount++;
  }

  return {
    stores: Array.from(resultMap.values()),
    addedCount,
    updatedCount,
    unchangedCount,
    invalidCount,
    errors,
  };
}

export function getBestieInChargeAssignments(): BestieStoreOwnership[] {
  if (typeof window === 'undefined') return INITIAL_BESTIE_OWNERSHIP;
  if (cachedBestieOwnership && cachedBestieOwnership.length > 0) {
    return cachedBestieOwnership;
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY_BESTIE_OWNERSHIP);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        cachedBestieOwnership = parsed;
        return parsed;
      }
    }
  } catch (e) {
    console.warn('Failed reading bestie ownership from localStorage:', e);
  }
  return INITIAL_BESTIE_OWNERSHIP;
}

export function saveBestieInChargeAssignments(assignments: BestieStoreOwnership[]): void {
  if (typeof window === 'undefined') return;
  cachedBestieOwnership = assignments;
  try {
    localStorage.setItem(STORAGE_KEY_BESTIE_OWNERSHIP, JSON.stringify(assignments));
  } catch (e) {
    console.warn('Failed saving bestie ownership to localStorage:', e);
  }
  void writeMasterStoresKeysToIdb({ [IDB_KEY_BESTIE]: assignments });
}

export function normalizePersonName(name?: string | null): string {
  return String(name || '')
    .replace(/\([^)]*\)/g, ' ')
    .toLowerCase()
    .replace(/[.,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isTokenInitialOrAbbrevMatch(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length <= 4 && b.startsWith(a)) return true;
  if (b.length <= 4 && a.startsWith(b)) return true;
  return false;
}

export function isSamePersonName(nameA?: string | null, nameB?: string | null): boolean {
  const normA = normalizePersonName(nameA);
  const normB = normalizePersonName(nameB);
  if (!normA || !normB) return false;
  if (normA === normB) return true;
  if (normA.includes(normB) || normB.includes(normA)) return true;

  const allTokensA = normA.split(' ').filter(Boolean);
  const allTokensB = normB.split(' ').filter(Boolean);

  const tokensA = allTokensA.filter((t) => t.length >= 3);
  const tokensB = allTokensB.filter((t) => t.length >= 3);
  if (tokensA.length >= 2 && tokensB.length >= 2) {
    if (tokensA[0] === tokensB[0] && tokensA[1] === tokensB[1]) return true;
    // Token overlap: if first name matches and at least 2 tokens match total
    if (tokensA[0] === tokensB[0]) {
      let matches = 0;
      for (const t of tokensA) {
        if (tokensB.includes(t)) matches++;
      }
      if (matches >= 2) return true;
    }
  }

  // Handle abbreviated/initial names such as "M Ghifary" vs "Muhammad Ghifary" or "Ahmad F" vs "Ahmad Fauzi"
  if (allTokensA.length >= 2 && allTokensB.length >= 2) {
    const firstMatch = isTokenInitialOrAbbrevMatch(allTokensA[0], allTokensB[0]);
    if (firstMatch) {
      const restA = allTokensA.slice(1);
      const restB = allTokensB.slice(1);
      const hasStrongRestMatch = restA.some((ta) =>
        restB.some((tb) => ta === tb && ta.length >= 4)
      );
      if (hasStrongRestMatch) return true;

      if (allTokensA[0] === allTokensB[0] && allTokensA[0].length >= 4) {
        const hasInitialSecond = restA.some((ta) =>
          restB.some((tb) => isTokenInitialOrAbbrevMatch(ta, tb))
        );
        if (hasInitialSecond) return true;
      }
    }
  }

  return false;
}

export function getStoreCodesOwnedByBestie(bestieName?: string | null): Set<string> {
  if (!bestieName) return new Set();
  const assignments = getBestieInChargeAssignments();
  const codes = new Set<string>();
  assignments.forEach((a) => {
    if (isSamePersonName(a.bestieName, bestieName) && a.storeCode) {
      codes.add(String(a.storeCode).trim().toUpperCase());
    }
  });
  return codes;
}

export function getBestieByStoreCode(storeCode?: string | null): string {
  if (!storeCode) return '';
  const code = String(storeCode).trim().toUpperCase();
  const assignments = getBestieInChargeAssignments();
  const found = assignments.find((a) => String(a.storeCode || '').trim().toUpperCase() === code);
  return found ? found.bestieName : '';
}

export function getStoresWithOwnership(targetBestieName?: string | null): StoreWithOwnership[] {
  const allStores = getMasterStores();
  const assignments = getBestieInChargeAssignments();
  const ownerByCode = new Map<string, string>();
  assignments.forEach((a) => {
    if (a.storeCode && a.bestieName) {
      ownerByCode.set(String(a.storeCode).trim().toUpperCase(), a.bestieName);
    }
  });

  const ownedCodes = targetBestieName ? getStoreCodesOwnedByBestie(targetBestieName) : new Set<string>();

  return allStores.map((s) => {
    const codeUpper = String(s.code || '').trim().toUpperCase();
    const ownerName = ownerByCode.get(codeUpper) || '';
    const isOwned = targetBestieName
      ? ownedCodes.has(codeUpper)
      : Boolean(ownerName);
    return {
      ...s,
      isOwnedByBestie: isOwned,
      ownerBestieName: ownerName,
    };
  });
}

const NON_STORE_QUERY_RE =
  /^(?:OFF|LIBUR|CUTI|SAKIT|IZIN|WEEKEND|STANDBY|WFH|WFO|HOME|RUMAH|HO|OFFICE|HEAD\s+OFFICE|DAY\s+OFF|TOWN\s*HALL(?:\s+.*)?|FMCU(?:\s+.*)?|BELUM\s+DITENTUKAN|TOKO\s+BELUM\s+DITENTUKAN|STORE)(\s*[\/\-]\s*(?:OFF|LIBUR|CUTI|SAKIT|IZIN|WEEKEND|STANDBY))?$/i;

export function extractTrailingBranchNumber(name?: string | null): string {
  const cleaned = String(name || '')
    .trim()
    .toUpperCase()
    .replace(/\s*\(\d{4}\)\s*(?:[-–]\s*.*)?$/, '')
    .trim();
  const m = cleaned.match(/(?:\s+|-)(\d+)$/);
  return m ? m[1] : '';
}

export function normalizeStoreNameForCompare(name?: string | null): string {
  let s = String(name || '')
    .trim()
    .replace(/^(?:audit\s*&\s*store\s*visit\s*[-–:]\s*cabang|audit\s*&\s*store\s*visit|visit\s*store|visit\s*toko|refershment\s*qsc|refreshment\s*qsc|visit|toko|cabang|familymart|fm)\b\s*[:\-–]?\s*/i, '')
    .replace(/\s*[-–]\s*sense\s*of\s*urgency$/i, '')
    .replace(/\s*\(\s*toko\s+belum\s+ditentukan\s*\)\s*$/i, '')
    .replace(/\s*\(\s*\d{4}\s*\)\s*(?:[-–]\s*.*)?$/i, '')
    .trim();

  if (
    !s ||
    /^(?:belum\s+ditentukan|toko\s+belum\s+ditentukan|store|toko\s+fmcu|-)$/i.test(s)
  ) {
    return '';
  }

  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function findMasterStoreByCodeOrName(query?: string | null): MasterStore | null {
  if (!query) return null;
  const raw = String(query).trim();
  if (!raw) return null;

  const rawUpper = raw.toUpperCase().replace(/\s+/g, ' ').trim();

  // Immediate guard: abaikan keyword non-toko (OFF, LIBUR, CUTI, SAKIT, TOWN HALL, FMCU, dsb.)
  if (NON_STORE_QUERY_RE.test(rawUpper)) {
    return null;
  }

  const stores = getMasterStores();

  // 1. Direct exact store code match
  const byCode = stores.find((s) => String(s.code).toUpperCase() === rawUpper);
  if (byCode) return byCode;

  // 2. Direct exact store name match BEFORE any prefix/paren stripping (preserves "FMI SUDIRMAN 7.8", "THE CITY TOWER (THAMRIN)", etc.)
  const byRawExactName = stores.find(
    (s) => String(s.name).toUpperCase().replace(/\s+/g, ' ').trim() === rawUpper
  );
  if (byRawExactName) return byRawExactName;

  // 3. Explicit store code pattern ONLY: "(3013)", "#3013", or leading "3013 - NAME" / "3013 — NAME"
  // (NEVER match arbitrary 4-letter words or years like "2026"!)
  const explicitCodeMatch =
    rawUpper.match(/(?:#|\()\s*(\d{4})\s*\)?/) ||
    rawUpper.match(/^(\d{4})\s*[-–—]\s+/);
  if (explicitCodeMatch) {
    const foundCode = stores.find(
      (s) => String(s.code).toUpperCase() === explicitCodeMatch[1].toUpperCase()
    );
    if (foundCode) return foundCode;
  }

  // 4. Build normalized candidates (strip agenda prefixes and trailing "(CODE) - City" or "(City)")
  const strippedPrefix = rawUpper
    .replace(
      /^(?:AUDIT\s*&\s*STORE\s*VISIT\s*[-–:]\s*CABANG|AUDIT\s*&\s*STORE\s*VISIT|VISIT\s*STORE|VISIT\s*TOKO|REFERSHMENT\s*QSC|REFRESHMENT\s*QSC|VISIT|TOKO|CABANG|FAMILYMART|FM)\b\s*[:\-–]?\s*/i,
      ''
    )
    .replace(/\s*[-–]\s*SENSE\s*OF\s*URGENCY$/i, '')
    .replace(/\s*\(TOKO\s+BELUM\s+DITENTUKAN\)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!strippedPrefix || NON_STORE_QUERY_RE.test(strippedPrefix)) {
    return null;
  }

  const withoutCodeCity = strippedPrefix
    .replace(/\s*\(\s*\d{4}\s*\)\s*(?:[-–]\s*.*)?$/, '')
    .trim();
  const withoutLastParen = withoutCodeCity.replace(/\s*\([^)]*\)\s*$/, '').trim();

  const exactCandidates = Array.from(
    new Set([strippedPrefix, withoutCodeCity, withoutLastParen].filter(Boolean))
  );

  for (const cand of exactCandidates) {
    if (NON_STORE_QUERY_RE.test(cand)) continue;
    const hit = stores.find((s) => {
      const sName = String(s.name).toUpperCase().replace(/\s+/g, ' ').trim();
      return sName === cand || sName === `BDG ${cand}`;
    });
    if (hit) return hit;
  }

  // 5. Safe unambiguous partial fallback:
  //    - Longest store name first (prevents "CONDET" hijacking "CONDET 2" or "THAMRIN" hijacking "THE CITY TOWER (THAMRIN)")
  //    - Strict branch-number parity (prevents "KEMANG 2" / "BULUNGAN 2" / "FATMAWATI RAYA 2" mutating into base branch)
  //    - Only match query>storeName when extra suffix is the store's own city or parenthetical/dash metadata
  //    - Only match storeName>query when query is >= 6 chars, whole-word, and UNIQUELY matches 1 store!
  const norm = withoutCodeCity || strippedPrefix;
  if (norm.length < 4 || NON_STORE_QUERY_RE.test(norm)) {
    return null;
  }
  const queryBranchNum = extractTrailingBranchNumber(norm);
  const sortedStores = [...stores].sort(
    (a, b) => String(b.name || '').length - String(a.name || '').length
  );

  // 5a. Query starts with exact store name + city/metadata suffix (e.g. "CIBUBUR DEPOK" or "CONDET 2 (Jakarta Timur)")
  for (const s of sortedStores) {
    const sName = String(s.name).toUpperCase().replace(/\s+/g, ' ').trim();
    if (!sName || sName.length < 3) continue;
    const sCity = String(s.city || '').toUpperCase().replace(/\s+/g, ' ').trim();
    const storeBranchNum = extractTrailingBranchNumber(sName);
    if (queryBranchNum !== storeBranchNum) continue;

    if (
      (sCity && norm === `${sName} ${sCity}`) ||
      norm.startsWith(`${sName} (`) ||
      norm.startsWith(`${sName} - `)
    ) {
      return s;
    }
  }

  // 5b. Unambiguous whole-word shorthand inside store name (ONLY if exactly 1 store matches)
  if (norm.length >= 6) {
    const wordRe = new RegExp(`\\b${norm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    const uniqueHits = sortedStores.filter((s) => {
      const sName = String(s.name).toUpperCase().replace(/\s+/g, ' ').trim();
      const storeBranchNum = extractTrailingBranchNumber(sName);
      if (queryBranchNum !== storeBranchNum) return false;
      return wordRe.test(sName);
    });
    if (uniqueHits.length === 1) {
      return uniqueHits[0];
    }
  }

  return null;
}

// Parse CSV from Google Sheet for Bestie In Charge
function parseCsvLine(line: string): string[] {
  const res: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      res.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  res.push(cur);
  return res;
}

export function parseBestieInChargeCsv(csvText: string): BestieStoreOwnership[] {
  if (!csvText) return [];
  const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const results: BestieStoreOwnership[] = [];
  for (let i = 1; i < lines.length; i++) {
    const row = parseCsvLine(lines[i]);
    if (!row || row.length < 3) continue;
    const bestieName = (row[0] || '').trim();
    const storeCode = (row[1] || '').trim().toUpperCase();
    const storeName = (row[2] || '').trim();
    const address = (row[3] || '').trim();
    const areaManager = (row[4] || '').trim();
    const regionalManager = (row[5] || '').trim();
    if (!bestieName || !storeCode || storeCode.length > 6) continue;
    if (bestieName.toLowerCase().includes('bestie in charge')) continue;
    results.push({
      bestieName,
      storeCode,
      storeName,
      address,
      areaManager,
      regionalManager,
    });
  }
  return results;
}

export async function syncBestieInChargeFromSheet(): Promise<{
  success: boolean;
  count: number;
  message: string;
}> {
  try {
    const res = await fetch(BESTIE_IN_CHARGE_SHEET_CSV_URL, { cache: 'no-store' });
    if (!res.ok) {
      return {
        success: false,
        count: getBestieInChargeAssignments().length,
        message: 'Gagal mengunduh CSV dari Google Sheets (HTTP ' + res.status + '). Menggunakan data lokal.',
      };
    }
    const csvText = await res.text();
    const parsed = parseBestieInChargeCsv(csvText);
    if (parsed.length > 50) {
      saveBestieInChargeAssignments(parsed);
      return {
        success: true,
        count: parsed.length,
        message: `Berhasil sinkronisasi live ${parsed.length} Toko Kepemilikan Bestie dari Google Sheets!`,
      };
    }
    return {
      success: false,
      count: getBestieInChargeAssignments().length,
      message: 'Data CSV dari Google Sheets kosong atau tidak valid.',
    };
  } catch (err) {
    console.warn('Bestie In Charge Sheet sync failed (using local seed):', err);
    return {
      success: false,
      count: getBestieInChargeAssignments().length,
      message: 'Koneksi ke Google Sheets gagal. Menggunakan 531 data kepemilikan lokal.',
    };
  }
}
