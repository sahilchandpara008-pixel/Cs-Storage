import 'dart:async';

import 'package:cloud_storage/services/inflight.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('same request twice while loading = one call, same answer', () async {
    final f = InFlight();
    var calls = 0;
    final c = Completer<String>();
    Future<String> load() {
      calls++;
      return c.future;
    }

    final a = f.run('post|u1|p1', load);
    final b = f.run('post|u1|p1', load);
    expect(calls, 1);
    c.complete('answer');
    expect(await a, 'answer');
    expect(await b, 'answer');
  });

  test('different requests are not shared', () async {
    final f = InFlight();
    var calls = 0;
    Future<int> load() async => ++calls;
    await Future.wait([
      f.run('post|u1|p1', load),
      f.run('post|u1|p2', load),
      f.run('post|u2|p1', load),
    ]);
    expect(calls, 3);
  });

  test('no caching after the answer', () async {
    final f = InFlight();
    var calls = 0;
    Future<int> load() async => ++calls;
    expect(await f.run('channel|u1|c1', load), 1);
    expect(f.pending, 0);
    expect(await f.run('channel|u1|c1', load), 2);
    expect(calls, 2);
  });

  test('an error reaches every caller and is cleared, so a retry works', () async {
    final f = InFlight();
    var calls = 0;
    final c = Completer<String>();
    Future<String> failing() {
      calls++;
      return c.future;
    }

    final a = f.run('post|u1|p1', failing);
    final b = f.run('post|u1|p1', failing);
    c.completeError(StateError('offline'));
    await expectLater(a, throwsA(isA<StateError>()));
    await expectLater(b, throwsA(isA<StateError>()));
    expect(calls, 1);
    expect(f.pending, 0);
    expect(await f.run('post|u1|p1', () async => 'ok'), 'ok');
  });
}
