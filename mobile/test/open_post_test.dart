import 'package:cloud_storage/models.dart';
import 'package:cloud_storage/widgets/open_post.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

Post _post(String id) => Post.fromJson({
  'id': id,
  'channel_id': 'c1',
  'title': 'Video $id',
  'published_at': '2026-10-01T10:00:00Z',
  'channels': {'name': 'Channel', 'icon_url': null},
  'post_items': const [],
});

void main() {
  Future<int> doubleTap(WidgetTester tester, TapGuard guard) async {
    final pushes = _PushCounter();
    final post = _post('p1');
    await tester.pumpWidget(
      MaterialApp(
        navigatorObservers: [pushes],
        home: Builder(
          builder: (context) => GestureDetector(
            onTap: () => openPost(
              context,
              post,
              guard: guard,
              page: (_) => const Scaffold(body: Text('post page')),
            ),
            child: const SizedBox(
              width: 200,
              height: 300,
              child: Text('poster'),
            ),
          ),
        ),
      ),
    );
    pushes.count = 0; // ignore the home route
    // Deliver two taps straight to the poster's tap handler, back to back,
    // before the page has opened. (A fast double tap can reach the handler
    // twice on a device; in tests Flutter drops the second simulated tap
    // once a route starts opening, so tester.tap twice would pass anyway.)
    final onTap = tester
        .widget<GestureDetector>(find.byType(GestureDetector).first)
        .onTap!;
    onTap();
    onTap();
    await tester.pumpAndSettle();
    return pushes.count;
  }

  testWidgets('a fast double tap opens the video once', (tester) async {
    expect(await doubleTap(tester, TapGuard()), 1);
  });

  testWidgets('without the guard the same double tap opens it twice', (
    tester,
  ) async {
    // Proves the test above really exercises the guard.
    expect(await doubleTap(tester, TapGuard(window: Duration.zero)), 2);
  });

  test(
    'taps on different posts are never blocked; same post again after 600 ms',
    () {
      var t = DateTime(2027, 1, 1, 12);
      final g = TapGuard(now: () => t);
      expect(g.allow('p1'), isTrue);
      expect(g.allow('p2'), isTrue);
      expect(g.allow('p1'), isTrue);
      expect(g.allow('p1'), isFalse);
      t = t.add(const Duration(milliseconds: 599));
      expect(g.allow('p1'), isFalse);
      t = t.add(const Duration(milliseconds: 601));
      expect(g.allow('p1'), isTrue);
    },
  );
}

class _PushCounter extends NavigatorObserver {
  int count = 0;
  @override
  void didPush(Route<dynamic> route, Route<dynamic>? previousRoute) => count++;
}
