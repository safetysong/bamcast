// 공용 저장소 Durable Object: 기본 "live" 하나 + 시연 관리자 화면이 여는 방 "r4821"처럼 방마다 하나(24시간 뒤 스스로 지움), 일은 모두 src/live.js(LiveCore)가 함(node 시험과 같은 코드)
// 바뀜 알림: 화면들이 웹소켓(잠자는 연결)으로 붙어 있다가 판 번호 {v}만 받고, 그때만 새 판을 읽음(몇 초마다 묻지 않아 무료 한도 안)
import { DurableObject } from "cloudflare:workers";
import { LiveCore } from "./live.js";

const MAX_SOCKET = 500;
const ROOM_KEEP = 24 * 3600e3, JUNK_KEEP = 10 * 60e3, ROOM_LIMIT = 20, PACK_KEEP = 60e3;

export class Live extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this._core = null;
    // 화면이 연결 유지용으로 보내는 "ping"에는 깨우지 않고 바로 "pong"
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }
  // 처음 쓸 때 만듦(지운 방은 누가 다시 열기 전까지 저장소를 쓰지 않음)
  get core() {
    if (!this._core) this._core = new LiveCore({ exec: (q, ...v) => this.ctx.storage.sql.exec(q, ...v).toArray() });
    return this._core;
  }
  // 표가 이미 있는지(한 번도 안 연 참여 코드면 없음): 없으면 표를 만들지 않고 「없는 방」(안 연 번호를 훑어 무료 쓰기 한도를 쓰지 못하게, #62)
  hasDb() {
    if (this._core) return true;
    try { return this.ctx.storage.sql.exec("SELECT 1 FROM sqlite_master WHERE type='table' AND name='meta'").toArray().length > 0; } catch { return true; }
  }
  async fetch(req) {
    if (req.headers.get("Upgrade") !== "websocket") return new Response("웹소켓만 받아요", { status: 426 });
    // 방 연결은 주소의 r가 4자리일 때만(다른 값이면 기본 판 연결, 엉뚱한 r로 기본 판에 지우기 예약이 걸리던 것 #62)
    if (/^\d{4}$/.test(new URL(req.url).searchParams.get("r") || "")) {
      if (!this.hasDb()) return new Response("없는 방이에요", { status: 404 });
      if (!this.core.get("room")) { await this.junk(); return new Response("없는 방이에요", { status: 404 }); }
    }
    if (this.ctx.getWebSockets().length >= MAX_SOCKET) return new Response("연결이 너무 많아요", { status: 503 });
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }
  async call(name, ip, body) {
    if (body && body.rm && name !== "claim" && !this.hasDb()) return name === "snapshot" ? { noroom: true } : { error: "없는 방이에요(참여 코드를 다시 확인해 주세요)", status: 404 };
    const before = this.core.v;
    if (body && body.rm && this.core.get("room")) await this.pack();
    const r = this.core.call(name, ip, body);
    if (name === "claim" && !r.error) await this.ctx.storage.setAlarm(Date.now() + ROOM_KEEP);
    else if (body && body.rm && !this.core.get("room")) await this.junk();
    if (this.core.v !== before) this.tell();
    return r;
  }
  // 안 연 참여 코드로 들어와 저장소만 생긴 경우: 10분 뒤 지움(기본 "live"에는 부르지 않음)
  async junk() { if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(Date.now() + JUNK_KEEP); }
  // 방 지키기: 같은 IP가 5분에 20번 넘게 방을 열지 못하게(기본 "live"에서만 부름)
  async gate(ip) { return this.core.allow("room:" + (ip || "x"), ROOM_LIMIT); }
  // 방이 열린 지 24시간: 연결을 닫고 저장소를 통째로 지움
  async alarm() {
    // 지킴이: 방이 아닌 저장소(서울 실시간 인구가 쌓인 기본 "live")는 어떤 까닭으로 예약이 걸려도 지우지 않음
    if (this.hasDb() && !this.core.get("room") && this.core.sql.exec("SELECT 1 FROM rt LIMIT 1").length) return;
    for (const ws of this.ctx.getWebSockets()) { try { ws.close(1000, "room closed"); } catch { /* 이미 닫힘 */ } }
    await this.ctx.storage.deleteAll();
    this._core = null;
  }
  // 밤 시계 셋: 방이 「어젯밤 다시 보기 · 지금 실제」면 실시간 인구가 쌓인 기본 "live"에서 그 밤 셈(rtPack)을 받아 둠(1분마다 새로)
  //   새 자료가 왔으면 판 번호를 올려 이 방 화면들이 새로 읽게 함, 못 받으면 가지고 있던 것 그대로(없으면 9월 11일로 보임)
  async pack() {
    const m = this.core.mode;
    if (m === "replay") return;
    const night = this.core.rtNight(m), e = this.core.ext;
    if (e && e.night === night && Date.now() - this._packAt < PACK_KEEP) return;
    this._packP ||= this.env.LIVE.getByName("live").rtPack(night).then((p) => {
      const old = this.core.ext;
      this.core.ext = p; this._packAt = Date.now();
      if (old && p && (old.night !== p.night || old.got !== p.got)) this.core.bump();
    }).catch(() => {}).finally(() => { this._packP = null; });
    await this._packP;
  }
  // AI 부르기 하루 상한(기본 "live"만 부름, 한 저장소라 서버 조각이 여럿이어도 한 번에 셈, 셈은 live.js aiTake)
  async aiTake(day, room, cap, roomCap) { return this.core.aiTake(day, room, cap, roomCap); }
  // AI 쓰임(토큰 수) 더하기·읽기, 셈은 live.js aiUse·aiUseGet
  async aiUse(day, kind, model, u) { return this.core.aiUse(day, kind, model, u); }
  async aiUseGet() { return this.core.aiUseGet(); }
  // 기본 "live"만 부름(방은 rt가 비어 있음)
  async rtPack(night) { return this.core.rtPack(night); }
  // 예약 실행이 받은 서울 실시간 인구를 넣음(밖에서 부르는 길 없음, LIVE_POST에 없음)
  async saveRt(rows, bad) { const n = this.core.rtSave(rows, bad); if (n) { this.core.bump(); this.tell(); } return n; }
  // 시연 상권 자세히(인구 밖 칸, 12/14): 화면에 안 쓰여 판 번호는 안 올림
  async saveRtx(x, t) { return this.core.rtxSave(x, t); }
  // AI 오늘 밤 조사(12/14): 예약 실행만 넣음, 이미 그 칸을 찾았는지 먼저 봄(Claude를 두 번 부르지 않게)
  // 서울 생활인구 날마다(12/17, src/spop.js): 예약 실행이 넣고, 서울시 화면이 GET /api/city_days로 읽음(기본 "live"만)
  async spopState() { return this.core.spopState(); }
  async spopSave(night, c, why, t) { return this.core.spopSave(night, c, why, t); }
  async spopGet(from) { return this.core.spopGet(from); }
  async scanHas(day, slot) { return this.core.scanHas(day, slot); }
  async saveScan(day, slot, t, x) { return this.core.scanSave(day, slot, t, x); }
  // 진행판 「지금 찾기」(#98): 10분 잠금·마지막 기록, 기본 "live"만 부름
  async scanNowTake(now, ai) { return this.core.scanNowTake(now, ai); }
  async scanNowPut(run) { return this.core.scanNowPut(run); }
  tell() {
    const m = JSON.stringify({ v: this.core.v });
    for (const ws of this.ctx.getWebSockets()) {
      try { ws.send(m); } catch { /* 끊긴 연결은 넘김 */ }
    }
  }
  async webSocketMessage() { /* 화면은 듣기만 함 */ }
  async webSocketClose(ws, code, reason) {
    try { ws.close(code, reason); } catch { /* 이미 닫힘 */ }
  }
  async webSocketError() {}
}
