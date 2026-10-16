// GET /api/v1/parking-lots (Tìm kiếm bãi gần nhất GPS)
export class ParkingLotService {
  static async getNearbyLots(params?: { lat?: number; lng?: number; query?: string }) {
    // TODO: Implement GET /api/v1/parking-lots
    return [];
  }

  static async getLotById(lotId: string) {
    // TODO: Implement GET /api/v1/parking-lots/{lotId}
    return null;
  }
}
