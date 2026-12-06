import 'dart:io' show Platform;
import 'dart:ui' show PlatformDispatcher;

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:package_info_plus/package_info_plus.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'backend.dart';

/// Google Ads app measurement needs the app version, Android version, phone
/// model, build ID and language of the install (no personal data). Sent
/// once, and again only if something changes (e.g. after an app update).
/// Never blocks or breaks the app.
class DeviceInfo {
  static const _ch = MethodChannel('cloudstorage/device');

  static Future<void> sync(SharedPreferences prefs, String installId) async {
    if (kIsWeb || !Platform.isAndroid) return;
    try {
      final info = Map<String, dynamic>.from(await _ch.invokeMethod('info') as Map);
      final app = (await PackageInfo.fromPlatform()).version;
      final l = PlatformDispatcher.instance.locale;
      final locale = l.countryCode == null || l.countryCode!.isEmpty
          ? l.languageCode
          : '${l.languageCode}_${l.countryCode}';
      final os = '${info['os'] ?? ''}';
      final model = '${info['model'] ?? ''}';
      final build = '${info['build'] ?? ''}';
      final key = [app, os, model, build, locale].join('|');
      if (prefs.getString('device_info_sent') == key) return;
      await Backend.recordDeviceInfo(installId,
          appVersion: app, os: os, model: model, build: build, locale: locale);
      await prefs.setString('device_info_sent', key);
    } catch (_) {
      // Measurement must never break the app; tried again next launch.
    }
  }
}
