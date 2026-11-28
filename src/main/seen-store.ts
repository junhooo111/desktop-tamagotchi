/**
 * "어디까지 알렸는지"를 적어 두는 작은 파일(market-seen.json): 열쇠 → 마지막으로 본 시각(ISO).
 * 펫 판매·꾸미기 판매·받은 선물·친구 소식이 같은 파일을 쓰므로, 저장할 때마다 파일을 새로 읽어서 합친다(서로의 열쇠를 덮지 않는다).
 */
import fs from 'node:fs';

export class SeenStore {
  /** file 은 경로이거나 경로를 돌려주는 함수(앱 경로가 정해진 뒤에 읽고 싶을 때) */
  constructor(private readonly fileOf: string | (() => string)) {}

  private get file(): string {
    return typeof this.fileOf === 'function' ? this.fileOf() : this.fileOf;
  }

  private read(): Record<string, string> {
    try {
      const raw: unknown = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      return typeof raw === 'object' && raw !== null ? (raw as Record<string, string>) : {};
    } catch {
      return {};
    }
  }

  get(key: string): string | undefined {
    return this.read()[key];
  }

  mark(key: string, iso: string): void {
    try {
      fs.writeFileSync(this.file, JSON.stringify({ ...this.read(), [key]: iso }));
    } catch (error) {
      console.error('알림 기록 저장 실패', error);
    }
  }

  /** 처음 보는 열쇠면 지금 시각으로 시작하고(옛 일을 쏟아 내지 않는다) undefined 를, 아니면 기록된 시각을 돌려준다. */
  startOrGet(key: string, now = new Date().toISOString()): string | undefined {
    const seen = this.get(key);
    if (seen) return seen;
    this.mark(key, now);
    return undefined;
  }
}
