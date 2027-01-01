/**
 * Lightweight zero-dependency schedule week & role utilities.
 * Extracted from scheduleExcelService so startup bundles (App, DesktopDashboard)
 * do not eagerly download the 89 KB Excel parser/exporter until Export/Import is used.
 */

export function getMondayOfWeek(dateInput?: string): string {
  const d = dateInput ? new Date(dateInput + 'T00:00:00') : new Date();
  if (isNaN(d.getTime())) {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }
  const day = d.getDay(); // 0=Minggu, 1=Senin, 2=Selasa, 3=Rabu, 4=Kamis, 5=Jumat, 6=Sabtu
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(d);
  monday.setDate(d.getDate() + diffToMonday);
  const yyyy = monday.getFullYear();
  const mm = String(monday.getMonth() + 1).padStart(2, '0');
  const dd = String(monday.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function getFullWeekDays(
  mondayStr: string
): { dayIndex: number; dayName: string; dateStr: string; isWeekend: boolean }[] {
  const baseMon = getMondayOfWeek(mondayStr);
  const dayNames = ['SENIN', 'SELASA', 'RABU', 'KAMIS', 'JUMAT', 'SABTU', 'MINGGU'];
  const result: { dayIndex: number; dayName: string; dateStr: string; isWeekend: boolean }[] = [];

  for (let i = 0; i < 7; i++) {
    const dt = new Date(baseMon + 'T00:00:00');
    dt.setDate(dt.getDate() + i);
    const yyyy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    const dd = String(dt.getDate()).padStart(2, '0');
    result.push({
      dayIndex: i,
      dayName: dayNames[i],
      dateStr: `${yyyy}-${mm}-${dd}`,
      isWeekend: i === 5 || i === 6,
    });
  }

  return result;
}

export function formatWeekRangeDisplay(mondayStr: string): string {
  const days = getFullWeekDays(mondayStr);
  if (days.length === 0) return mondayStr;
  const startParts = days[0].dateStr.split('-');
  const endParts = days[days.length - 1].dateStr.split('-');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const startDay = parseInt(startParts[2], 10);
  const endDay = parseInt(endParts[2], 10);
  const startMonth = months[parseInt(startParts[1], 10) - 1];
  const endMonth = months[parseInt(endParts[1], 10) - 1];
  const year = endParts[0];

  if (startMonth === endMonth) {
    return `${String(startDay).padStart(2, '0')} - ${String(endDay).padStart(2, '0')} ${startMonth} ${year}`;
  }
  return `${String(startDay).padStart(2, '0')} ${startMonth} - ${String(endDay).padStart(2, '0')} ${endMonth} ${year}`;
}

export function isGenericStaffRole(role?: string): boolean {
  const r = String(role || '').trim();
  return (
    !r ||
    /^(fmcu specialist|fmcu field operations|fmcu field specialist|field staff fmcu|field specialist fmcu|field operations|bestie fmcu|bestie field fmcu|staff lapangan fmcu|staff fmcu|staff|user|-)$/i.test(
      r
    )
  );
}
