// Danh sách Giám sát khu vực (Supervisor) và các cửa hàng quản lý — nguồn: cửa hàng.xlsx
export interface SupervisorGroup {
  region: string;
  supervisor: string;
  stores: string[];
}

export const SUPERVISOR_DIRECTORY: SupervisorGroup[] = [
  {
    "region": "MIỀN TÂY2",
    "supervisor": "ĐINH TUẤN HUY",
    "stores": [
      "OPPO Experience & Service Store An Giang",
      "OPPO Experience & Service Store Bạc Liêu",
      "OPPO Experience & Service Store Cà Mau",
      "OPPO Experience & Service Store Đồng Tháp",
      "OPPO Experience & Service Store Kiên Giang",
      "OPPO Experience & Service Store Sóc Trăng",
      "OPPO Experience & Service Store Phú Quốc"
    ]
  },
  {
    "region": "MIỀN BẮC1",
    "supervisor": "VŨ THỊ CẨM VÂN",
    "stores": [
      "OPPO Experience & Service Store Bắc Ninh",
      "OPPO Experience & Service Store Lê Văn Lương",
      "OPPO Experience & Service Store Lê Đại Hành",
      "OPPO Experience & Service Store Quảng Ninh",
      "OPPO Experience & Service Store Thái Nguyên",
      "OPPO Experience & Service Store Thanh Hóa",
      "OPPO Experience & Service Store Sơn La",
      "OPPO Send-in Repair Center Hà Nội"
    ]
  },
  {
    "region": "ĐÔNG NAM BỘ",
    "supervisor": "NGÔ XUÂN HÙNG",
    "stores": [
      "OPPO Experience & Service Store Biên Hòa",
      "OPPO Experience & Service Store Bình Dương",
      "OPPO Experience & Service Store Bình Phước",
      "OPPO Experience & Service Store Phan Thiết",
      "OPPO Experience & Service Store Buôn Ma Thuột",
      "OPPO Experience & Service Store Đà Lạt",
      "OPPO Experience & Service Store Vũng Tàu"
    ]
  },
  {
    "region": "MIỀN TÂY1",
    "supervisor": "HOA QUỐC THẮNG",
    "stores": [
      "OPPO Experience & Service Store Cần Thơ",
      "OPPO Experience & Service Store Long An",
      "OPPO Experience & Service Store Tây Ninh",
      "OPPO Experience & Service Store Tiền Giang",
      "OPPO Experience & Service Store Trà Vinh",
      "OPPO Experience & Service Store Vĩnh Long",
      "OPPO Send-in Repair Center Cần Thơ"
    ]
  },
  {
    "region": "MIỀN TRUNG",
    "supervisor": "ĐINH VĂN TÙNG",
    "stores": [
      "OPPO Experience & Service Store Đà Nẵng",
      "OPPO Experience & Service Store Gia Lai",
      "OPPO Experience & Service Store Huế",
      "OPPO Experience & Service Store Nha Trang",
      "OPPO Experience & Service Store Quy Nhơn"
    ]
  },
  {
    "region": "MIỀN BẮC2",
    "supervisor": "TRẦN CÔNG MINH",
    "stores": [
      "OPPO Experience & Service Store Hải Phòng",
      "OPPO Experience & Service Store Lạng Sơn",
      "OPPO Experience & Service Store Nam Định",
      "OPPO Experience & Service Store Việt Trì",
      "OPPO Experience & Service Store Nghệ An",
      "OPPO Experience & Service Store Vĩnh Yên",
      "OPPO Experience & Service Store Hưng Yên"
    ]
  },
  {
    "region": "HCM",
    "supervisor": "NGUYỄN TRẦN NGỌC DUNG",
    "stores": [
      "OPPO Experience & Service Store Bến Thành",
      "OPPO Experience & Service Store Tân Bình",
      "OPPO Experience & Service Store Linh Xuân",
      "OPPO Experience & Service Store Phú Lâm",
      "OPPO Send-in Repair Center Hồ Chí Minh"
    ]
  }
];

export const ALL_STORES: string[] = SUPERVISOR_DIRECTORY.flatMap(g => g.stores);

function norm(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function storesForSupervisor(nameOrRegion: string): string[] {
  const key = norm(nameOrRegion);
  if (!key) return [];
  const match = SUPERVISOR_DIRECTORY.find(
    g => norm(g.supervisor) === key || norm(g.region) === key
  );
  return match ? [...match.stores] : [];
}
