/**
 * Service tải file cấu hình 3D Layout của bãi đỗ
 * @unimplemented Chưa triển khai trên backend API
 */
export class LayoutService {
  /** Cờ đánh dấu tính năng chưa được triển khai trên backend */
  static readonly isImplemented: boolean = false;

  /**
   * Tải cấu hình 3D Layout từ URL
   * @unimplemented Chưa có API endpoint hỗ trợ fetch 3D layout JSON configuration
   */
  static async fetchLayout(layoutUrl: string) {
    console.warn(`[LayoutService] fetchLayout(${layoutUrl}) - [UNIMPLEMENTED]: Chưa hỗ trợ fetch cấu hình 3D layout.`);
    return null;
  }
}

