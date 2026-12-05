window.SG = window.SG || {};

SG.meds = [
  { id: 1, name: "Biogesic 500mg",    generic: "Paracetamol",                                  category: "Pain & Fever", rx: false, desc: "Relief of mild to moderate pain and fever." },
  { id: 2, name: "Neozep Forte",      generic: "Phenylephrine / Chlorphenamine / Paracetamol", category: "Cold & Flu",   rx: false, desc: "Relief of colds, stuffy nose and sneezing." },
  { id: 3, name: "Amoxicillin 500mg", generic: "Amoxicillin",                                  category: "Antibiotics",  rx: true,  desc: "Antibiotic for bacterial infections. Prescription required." },
  { id: 4, name: "Losartan 50mg",     generic: "Losartan Potassium",                           category: "Heart & BP",   rx: true,  desc: "Used to treat high blood pressure. Prescription required." },
  { id: 5, name: "Loperamide 2mg",    generic: "Loperamide",                                   category: "Digestive",    rx: false, desc: "Short-term relief of diarrhea." },
  { id: 6, name: "Cetirizine 10mg",   generic: "Cetirizine",                                   category: "Allergy",      rx: false, desc: "Relief of allergy symptoms such as itching and sneezing." },
  { id: 7, name: "Ibuprofen 200mg",   generic: "Ibuprofen",                                    category: "Pain & Fever", rx: false, desc: "Anti-inflammatory pain reliever." }
];

// stock: { medId: { q: quantity, p: price in PHP } }
SG.stores = [
  { id: 1, name: "Botica Maria",        area: "Ermita",      address: "123 M.H. del Pilar St.", lat: 14.5826, lng: 120.9847, km: 0.4, open: "08:00", close: "22:00", updatedMin: 2,
    stock: { 1:{q:42,p:6}, 2:{q:15,p:9}, 3:{q:0,p:14},  4:{q:20,p:11}, 6:{q:8,p:8}, 7:{q:30,p:7} } },
  { id: 2, name: "Rx Express Pharmacy", area: "Malate",      address: "45 Adriatico St.",       lat: 14.5665, lng: 120.9917, km: 1.1, open: "00:00", close: "24:00", updatedMin: 5,
    stock: { 1:{q:5,p:7},  3:{q:30,p:15}, 5:{q:12,p:10}, 6:{q:0,p:9},  7:{q:4,p:8} } },
  { id: 3, name: "Gamot Plus",          area: "Makati",      address: "9 Jupiter St.",          lat: 14.5646, lng: 121.0300, km: 3.2, open: "09:00", close: "20:00", updatedMin: 11,
    stock: { 1:{q:60,p:6}, 2:{q:2,p:9},   4:{q:0,p:12},  5:{q:25,p:9}, 7:{q:18,p:7} } },
  { id: 4, name: "Kalusugan Drugstore", area: "Quezon City", address: "77 Timog Ave.",          lat: 14.6340, lng: 121.0345, km: 9.5, open: "07:00", close: "19:00", updatedMin: 1,
    stock: { 1:{q:22,p:6}, 3:{q:9,p:14},  4:{q:14,p:10}, 6:{q:30,p:8} } }
];