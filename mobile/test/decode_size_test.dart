import 'package:cloud_storage/widgets/decode_size.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('tall box (poster): decode height = height x ratio x 1.25', () {
    final s = coverDecodeSize(100, 150, 3);
    expect(s.width, isNull);
    expect(s.height, (150 * 3 * 1.25).ceil());
  });

  test('wide box: decode width = max(width, height x 16/9) x ratio', () {
    final s = coverDecodeSize(320, 100, 2);
    expect(s.width, 640); // 320 > 100 x 16/9
    expect(s.height, isNull);
    final t = coverDecodeSize(200, 180, 2); // 180 x 16/9 = 320 > 200
    expect(t.width, 640);
  });

  test('square box (channel icon): width from height x 16/9', () {
    final s = coverDecodeSize(56, 56, 2.5);
    expect(s.width, (56 * 16 / 9 * 2.5).ceil());
    expect(s.height, isNull);
  });

  test('unbounded or empty box: full size', () {
    expect(coverDecodeSize(double.infinity, 200, 2), (width: null, height: null));
    expect(coverDecodeSize(200, double.infinity, 2), (width: null, height: null));
    expect(coverDecodeSize(0, 0, 2), (width: null, height: null));
  });
}
