/// Shares identical reads that are still loading: while a call for [key] is
/// in flight, asking again returns the same Future instead of making a second
/// network call. The entry is removed as soon as the call completes or fails,
/// so nothing is cached after the answer, every caller gets the error, and a
/// retry starts a new call straight away.
///
/// Use for read-only calls only (never for writes or payments). The key must
/// include the action, the user id and the arguments.
class InFlight {
  final Map<String, Future<Object?>> _pending = {};

  Future<T> run<T>(String key, Future<T> Function() load) {
    final existing = _pending[key];
    if (existing != null) return existing as Future<T>;
    final future = load();
    _pending[key] = future;
    // Remove on completion either way; the returned Future still carries the
    // result or error to every caller.
    // (Block bodies: returning the removed Future here would chain to it and
    // raise its error a second time, unhandled.)
    future.then<void>(
      (_) {
        _pending.remove(key);
      },
      onError: (Object _, StackTrace _) {
        _pending.remove(key);
      },
    );
    return future;
  }

  /// Number of calls still loading (for tests).
  int get pending => _pending.length;
}
