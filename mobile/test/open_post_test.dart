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
  testWidgets('a fast double tap opens the video once', (tester) async {
    final guard = TapGuard();
    var opened = 0;
    final post = _post('p1');
    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (context) => GestureDetector(
            onTap: () => openPost(
              context,
              post,
              guard: guard,
              page: (_) {
                opened++;
                return const Scaffold(body: Text('post page'));
              },
            ),
            child: const SizedBox(width: 200, height: 300, child: Text('poster')),
          ),
        ),
      ),
    );
    await tester.tap(find.text('poster'));
    await tester.pump(const Duration(milliseconds: 50));
    await tester.tap(find.text('poster'), warnIfMissed: false);
    await tester.pumpAndSettle();
    expect(opened, 1);
    expect(find.text('post page'), findsOneWidget);
  });

  test('taps on different posts are never blocked; same post again after 600 ms', () {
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
  });
}
