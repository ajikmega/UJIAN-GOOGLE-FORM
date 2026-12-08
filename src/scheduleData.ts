export interface ASATScheduleItem {
  id: string;
  no: number;
  day: string;
  date: string; // YYYY-MM-DD
  dateDisplay: string; // e.g., '2-Jun-2026'
  time: string; // e.g., '07.30-09.00'
  subjects: {
    X: {
      AKL: string;
      TSM: string;
      DKV: string;
    };
    XI: {
      AKL: string;
      MPLB: string;
      DKV: string;
    };
  };
}

export const ASAT_OFFICIAL_SCHEDULE: ASATScheduleItem[] = [
  // --- SELASA, 2-JUN-2026 ---
  {
    id: 'asat-1a',
    no: 1,
    day: 'Selasa',
    date: '2026-06-02',
    dateDisplay: '2-Jun-2026',
    time: '07.30-09.00',
    subjects: {
      X: { AKL: 'Aqidah/Akhlak', TSM: 'Aqidah/Akhlak', DKV: 'Aqidah/Akhlak' },
      XI: { AKL: 'Aqidah/Akhlak', MPLB: 'Aqidah/Akhlak', DKV: 'Aqidah/Akhlak' }
    }
  },
  {
    id: 'asat-1b',
    no: 1,
    day: 'Selasa',
    date: '2026-06-02',
    dateDisplay: '2-Jun-2026',
    time: '09.30-11.00',
    subjects: {
      X: { AKL: 'Tarikh', TSM: 'Tarikh', DKV: 'Tarikh' },
      XI: { AKL: 'Tarikh', MPLB: 'Tarikh', DKV: 'Tarikh' }
    }
  },

  // --- RABU, 3-JUN-2026 ---
  {
    id: 'asat-2a',
    no: 2,
    day: 'Rabu',
    date: '2026-06-03',
    dateDisplay: '3-Jun-2026',
    time: '07.30-09.00',
    subjects: {
      X: { AKL: "Qur'an/Hadits PAI", TSM: "Qur'an/Hadits PAI", DKV: "Qur'an/Hadits PAI" },
      XI: { AKL: "Qur'an/Hadits PAI", MPLB: "Qur'an/Hadits PAI", DKV: "Qur'an/Hadits PAI" }
    }
  },
  {
    id: 'asat-2b',
    no: 2,
    day: 'Rabu',
    date: '2026-06-03',
    dateDisplay: '3-Jun-2026',
    time: '09.30-11.00',
    subjects: {
      X: { AKL: 'Pend. Fikih', TSM: 'Pend. Fikih', DKV: 'Pend. Fikih' },
      XI: { AKL: 'Pend. Fikih', MPLB: 'Pend. Fikih', DKV: 'Pend. Fikih' }
    }
  },

  // --- KAMIS, 4-JUN-2026 ---
  {
    id: 'asat-3a',
    no: 3,
    day: 'Kamis',
    date: '2026-06-04',
    dateDisplay: '4-Jun-2026',
    time: '07.30-09.00',
    subjects: {
      X: { AKL: 'Bahasa Arab', TSM: 'Bahasa Arab', DKV: 'Bahasa Arab' },
      XI: { AKL: 'Bahasa Arab', MPLB: 'Bahasa Arab', DKV: 'Bahasa Arab' }
    }
  },
  {
    id: 'asat-3b',
    no: 3,
    day: 'Kamis',
    date: '2026-06-04',
    dateDisplay: '4-Jun-2026',
    time: '09.30-11.00',
    subjects: {
      X: { AKL: 'Kemuhammadiyahan', TSM: 'Kemuhammadiyahan', DKV: 'Kemuhammadiyahan' },
      XI: { AKL: 'Kemuhammadiyahan', MPLB: 'Kemuhammadiyahan', DKV: 'Kemuhammadiyahan' }
    }
  },

  // --- JUMAT, 5-JUN-2026 ---
  {
    id: 'asat-4a',
    no: 4,
    day: 'Jumat',
    date: '2026-06-05',
    dateDisplay: '5-Jun-2026',
    time: '07.30-08.30',
    subjects: {
      X: { AKL: 'Bahasa Indonesia', TSM: 'Bahasa Indonesia', DKV: 'Bahasa Indonesia' },
      XI: { AKL: 'Bahasa Indonesia', MPLB: 'Bahasa Indonesia', DKV: 'Bahasa Indonesia' }
    }
  },
  {
    id: 'asat-4b',
    no: 4,
    day: 'Jumat',
    date: '2026-06-05',
    dateDisplay: '5-Jun-2026',
    time: '08.30-09.30',
    subjects: {
      X: { AKL: 'PKn', TSM: 'PKn', DKV: 'PKn' },
      XI: { AKL: 'PKn', MPLB: 'PKn', DKV: 'PKn' }
    }
  },
  {
    id: 'asat-4c',
    no: 4,
    day: 'Jumat',
    date: '2026-06-05',
    dateDisplay: '5-Jun-2026',
    time: '10.00-11.00',
    subjects: {
      X: { AKL: 'Sejarah', TSM: 'Sejarah', DKV: 'Sejarah' },
      XI: { AKL: 'Sejarah', MPLB: 'Sejarah', DKV: 'Sejarah' }
    }
  },

  // --- SENIN, 8-JUN-2026 ---
  {
    id: 'asat-5a',
    no: 5,
    day: 'Senin',
    date: '2026-06-08',
    dateDisplay: '8-Jun-2026',
    time: '07.30-08.30',
    subjects: {
      X: { AKL: 'Informatika', TSM: 'Informatika', DKV: 'Informatika' },
      XI: { AKL: 'Kreatifitas, Inovasi dan Kwu', MPLB: 'Kreatifitas, Inovasi dan Kwu', DKV: 'Kreatifitas, Inovasi dan Kwu' }
    }
  },
  {
    id: 'asat-5b',
    no: 5,
    day: 'Senin',
    date: '2026-06-08',
    dateDisplay: '8-Jun-2026',
    time: '08.30-09.30',
    subjects: {
      X: { AKL: 'Pendjas Kesorga', TSM: 'Pendjas Kesorga', DKV: 'Pendjas Kesorga' },
      XI: { AKL: 'Pendjas Kesorga', MPLB: 'Pendjas Kesorga', DKV: 'Pendjas Kesorga' }
    }
  },
  {
    id: 'asat-5c',
    no: 5,
    day: 'Senin',
    date: '2026-06-08',
    dateDisplay: '8-Jun-2026',
    time: '10.00-11.30',
    subjects: {
      X: { AKL: 'Matematika', TSM: 'Matematika', DKV: 'Matematika' },
      XI: { AKL: 'Matematika', MPLB: 'Matematika', DKV: 'Matematika' }
    }
  },

  // --- SELASA, 9-JUN-2026 ---
  {
    id: 'asat-6a',
    no: 6,
    day: 'Selasa',
    date: '2026-06-09',
    dateDisplay: '9-Jun-2026',
    time: '07.30-08.30',
    subjects: {
      X: { AKL: 'Bahasa Inggris', TSM: 'Bahasa Inggris', DKV: 'Bahasa Inggris' },
      XI: { AKL: 'Bahasa Inggris', MPLB: 'Bahasa Inggris', DKV: 'Bahasa Inggris' }
    }
  },
  {
    id: 'asat-6b',
    no: 6,
    day: 'Selasa',
    date: '2026-06-09',
    dateDisplay: '9-Jun-2026',
    time: '08.30-09.30',
    subjects: {
      X: { AKL: 'IPAS', TSM: 'IPAS', DKV: 'IPAS' },
      XI: { AKL: 'Marketing Digital', MPLB: 'Marketing Digital', DKV: 'Desain Grafis' }
    }
  },
  {
    id: 'asat-6c',
    no: 6,
    day: 'Selasa',
    date: '2026-06-09',
    dateDisplay: '9-Jun-2026',
    time: '10.00-11.00',
    subjects: {
      X: { AKL: 'Seni Budaya', TSM: 'Seni Budaya', DKV: 'Seni Budaya' },
      XI: { AKL: 'KKA', MPLB: 'KKA', DKV: 'KKA' }
    }
  },

  // --- RABU, 10-JUN-2026 ---
  {
    id: 'asat-7a',
    no: 7,
    day: 'Rabu',
    date: '2026-06-10',
    dateDisplay: '10-Jun-2026',
    time: '07.30-08.30',
    subjects: {
      X: { AKL: 'Bahasa Jawa', TSM: 'Bahasa Jawa', DKV: 'Bahasa Jawa' },
      XI: { AKL: 'Bahasa Jawa', MPLB: 'Bahasa Jawa', DKV: 'Bahasa Jawa' }
    }
  },
  {
    id: 'asat-7b',
    no: 7,
    day: 'Rabu',
    date: '2026-06-10',
    dateDisplay: '10-Jun-2026',
    time: '08.30-10.00',
    subjects: {
      X: { AKL: 'Dasar-dasar AKL', TSM: 'Dasar-dasar TSM', DKV: 'Dasar-dasar DKV' },
      XI: { AKL: 'Konsentrasi Keahlian AKL', MPLB: 'Konsentrasi Keahlian MPLB', DKV: 'Konsentrasi Keahlian DKV' }
    }
  }
];
