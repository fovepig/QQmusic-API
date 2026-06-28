/** 登录相关 API 模块 */

import { ApiModule } from "./_base.js";
import { Request } from "../core/request.js";
import { Platform } from "../core/versioning.js";
import { hash33 } from "../utils/common.js";
import { Credential } from "../models/request.js";
import type { Credential as CredentialType } from "../models/request.js";
import { QR, QRLoginResult, QRCodeLoginEvents, PhoneAuthCodeResult, PhoneLoginEvents, type QRLoginType } from "../models/login.js";

export class LoginApi extends ApiModule {
  /** 检查凭证是否过期 */
  async checkExpired(credential: Credential): Promise<boolean> {
    try {
      if (credential.musickey) {
        const resp = await this._request("GET",
          `https://c6.y.qq.com/rsc/fcgi-bin/fcg_get_profile_homepage.fcg?g_tk=${hash33(credential.musickey, 5381)}&loginUin=${credential.musicid}&hostUin=${credential.musicid}&userid=${credential.musicid}`,
          credential, Platform.WEB);
        const data = await (resp as Response).json();
        return (data as Record<string, unknown>).code !== 0;
      }
      const result = await this._buildRequest({
        module: "music.UserInfo.userInfoServer", method: "GetLoginUserInfo",
        param: {}, credential, isJce: true,
      });
      return !result;
    } catch {
      return true;
    }
  }

  /** 刷新登录凭证 */
  refreshCredential(credential: Credential): Request {
    return this._buildRequest({
      module: "music.login.LoginServer",
      method: "Login",
      param: {
        openid: credential.openid, refresh_token: credential.refreshToken,
        musickey: credential.musickey, refresh_key: credential.refreshKey,
        loginMode: 2,
      },
      comm: { tmeLoginType: credential.loginType },
      credential,
    }) as Request;
  }

  /** 退出登录 */
  logout(credential?: Credential | null): Request {
    return this._buildRequest({
      module: "music.login.LoginServer",
      method: "Logout",
      param: {},
      credential,
      requireLogin: true,
    }) as Request;
  }

  /** 获取登录二维码 */
  async getQrcode(loginType: QRLoginType): Promise<QR> {
    if (loginType === "qq") {
      const resp = await this._request("GET",
        "https://ssl.ptlogin2.qq.com/ptqrshow?appid=716027609&daid=383&pt_3rd_aid=100497308&e=2&l=M&s=3&d=72&v=4&t=0.1");
      const data = Buffer.from(await (resp as Response).arrayBuffer());
      const qrsig = (resp as Response).headers.get("set-cookie")?.match(/qrsig=([^;]+)/)?.[1] || "";
      return new QR(new Uint8Array(data), "qq", "image/png", qrsig);
    }
    // WeChat
    const resp = await this._request("GET",
      `https://open.weixin.qq.com/connect/qrconnect?appid=wx48db31d50e334801&redirect_uri=https://y.qq.com&response_type=code&scope=snsapi_login`);
    const text = await (resp as Response).text();
    const uuid = text.match(/uuid=([^"&]+)/)?.[1] || "";
    const imgResp = await this._request("GET", `https://open.weixin.qq.com/connect/qrcode/${uuid}`);
    const imgData = Buffer.from(await (imgResp as Response).arrayBuffer());
    return new QR(new Uint8Array(imgData), "wx", "image/jpeg", uuid);
  }

  /** 轮询 QR 码登录状态 */
  async checkQrcode(qrcode: QR): Promise<QRLoginResult> {
    if (qrcode.qrType === "qq") {
      const ptqrtoken = hash33(qrcode.identifier);
      const resp = await this._request("GET",
        `https://ssl.ptlogin2.qq.com/ptqrlogin?ptqrtoken=${ptqrtoken}&action=0-0-0&js_cb=ptuiCB`);
      const text = await (resp as Response).text();
      // Parse ptuiCB response
      const match = text.match(/ptuiCB\('([^']*)','([^']*)','([^']*)','([^']*)','([^']*)',\s*'([^']*)'/);
      if (!match) return new QRLoginResult(QRCodeLoginEvents.TIMEOUT);
      const code = parseInt(match[1]);
      if (code === 0) {
        // Parse uin and sigx for QQ auth
        const uin = match[6];
        const sigx = match[5];
        return await this._authorizeQQQR(uin, sigx);
      }
      if (code === 66) return new QRLoginResult(QRCodeLoginEvents.SCAN);
      if (code === 67) return new QRLoginResult(QRCodeLoginEvents.CONF);
      if (code === 65) return new QRLoginResult(QRCodeLoginEvents.TIMEOUT);
      return new QRLoginResult(QRCodeLoginEvents.REFUSE);
    }
    // WeChat
    const resp = await this._request("GET",
      `https://lp.open.weixin.qq.com/connect/l/qrconnect?uuid=${qrcode.identifier}&_=${Date.now()}`);
    const text = await (resp as Response).text();
    const errCode = text.match(/wx_errcode=(\d+)/)?.[1];
    if (errCode === "405") return new QRLoginResult(QRCodeLoginEvents.DONE,
      await this._authorizeWxQR(text.match(/wx_code=([^&]+)/)?.[1] || ""));
    if (errCode === "408") return new QRLoginResult(QRCodeLoginEvents.SCAN);
    if (errCode === "404") return new QRLoginResult(QRCodeLoginEvents.CONF);
    return new QRLoginResult(QRCodeLoginEvents.TIMEOUT);
  }

  /** 发送手机验证码 */
  sendAuthcode(phone: string, countryCode: string = "+86"): Request {
    return this._buildRequest({
      module: "music.login.LoginServer",
      method: "SendPhoneAuthCode",
      param: { tmeAppid: "qqmusic", areaCode: countryCode, phoneNo: phone },
      comm: { tmeLoginMethod: 3 },
      platform: Platform.ANDROID,
    }) as Request;
  }

  /** 手机验证码登录 */
  phoneAuthorize(phone: string, authCode: string): Request {
    return this._buildRequest({
      module: "music.login.LoginServer",
      method: "Login",
      param: { code: authCode, loginMode: 1, phoneNo: phone },
      comm: { tmeLoginMethod: 3, tmeLoginType: 0 },
      platform: Platform.ANDROID,
    }) as Request;
  }

  // ─── Internal QR auth methods ───────────────────────────

  private async _authorizeQQQR(uin: string, sigx: string): Promise<QRLoginResult> {
    try {
      // Step 1: check_sig
      const checkResp = await this._request("GET",
        `https://ssl.ptlogin2.graph.qq.com/check_sig?uin=${uin}&ptsigx=${sigx}&aid=716027609`);
      // Step 2: OAuth authorize
      const authResp = await this._request("GET",
        `https://graph.qq.com/oauth2.0/authorize?client_id=100497308&response_type=code&scope=get_user_info`);
      const redirectUrl = (authResp as Response).url;
      const code = new URL(redirectUrl).searchParams.get("code") || "";

      // Step 3: QQConnect login
      const result = await this._buildRequest({
        module: "QQConnectLogin.LoginServer", method: "QQLogin",
        param: { code }, isJce: true,
        comm: { tmeLoginType: 2 },
      });
      const cred = new Credential(result as Record<string, unknown>);
      return new QRLoginResult(QRCodeLoginEvents.DONE, cred);
    } catch {
      return new QRLoginResult(QRCodeLoginEvents.TIMEOUT);
    }
  }

  private async _authorizeWxQR(code: string): Promise<Credential> {
    const result = await this._buildRequest({
      module: "music.login.LoginServer", method: "Login",
      param: { code, strAppid: "wx48db31d50e334801" },
      comm: { tmeLoginType: 1 },
    });
    return new Credential(result as Record<string, unknown>);
  }
}
