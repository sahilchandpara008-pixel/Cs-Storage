import 'package:flutter/material.dart';

import '../models.dart';
import '../screens/post_screen.dart';

/// Ignores a second tap on the SAME post within [window]. A fast double tap
/// on a poster used to open the video page twice. Taps on different posts
/// are never blocked.
class TapGuard {
  final Duration window;
  final DateTime Function() now;
  String? _lastId;
  DateTime? _lastAt;

  TapGuard({
    this.window = const Duration(milliseconds: 600),
    DateTime Function()? now,
  }) : now = now ?? DateTime.now;

  /// True when this tap should go through.
  bool allow(String id) {
    final t = now();
    if (_lastId == id && _lastAt != null && t.difference(_lastAt!) < window) {
      return false;
    }
    _lastId = id;
    _lastAt = t;
    return true;
  }
}

final _guard = TapGuard();

/// Opens the post page, unless the same post was just opened. [page] and
/// [guard] are only for tests.
void openPost(
  BuildContext context,
  Post post, {
  WidgetBuilder? page,
  TapGuard? guard,
}) {
  if (!(guard ?? _guard).allow(post.id)) return;
  Navigator.of(context).push(
    MaterialPageRoute(
      builder: page ?? (_) => PostScreen(postId: post.id, initial: post),
    ),
  );
}
