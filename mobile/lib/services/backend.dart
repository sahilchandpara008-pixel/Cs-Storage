import 'dart:typed_data';

import 'package:cross_file/cross_file.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:tus_client_dart/tus_client_dart.dart';
import 'package:uuid/uuid.dart';

import '../models.dart';
import 'blocks.dart';
import 'inflight.dart';

SupabaseClient get sb => Supabase.instance.client;
const _uuid = Uuid();

/// All data access. Every rule (audience, premium, approvals) is enforced by
/// the database, so these calls just ask for data and report errors.
class Backend {
  // ---------------------------------------------------------------- status
  static Future<UserStatus?> status() async {
    final res = await sb.rpc('my_status');
    if (res == null) return null;
    return UserStatus.fromJson(Map<String, dynamic>.from(res as Map));
  }

  /// Free mode: an organic user asks the owner for full access.
  static Future<String?> requestFullAccess() async =>
      await sb.rpc('request_full_access') as String?;

  /// Google Play build only: 15 GB of free cloud storage after login.
  static Future<void> enablePlayFreeCloud() => sb.rpc('enable_play_free_cloud');

  static Future<String?> recordInstall(
    String installId,
    String status,
    String? referrer, {
    DateTime? clickTs,
  }) async {
    final res = await sb.rpc(
      'record_install',
      params: {
        'p_install_id': installId,
        'p_referrer_status': status,
        'p_referrer': referrer,
        'p_click_ts': clickTs?.toUtc().toIso8601String(),
        'p_install_ts': DateTime.now().toUtc().toIso8601String(),
      },
    );
    return res as String?;
  }

  /// Meta ad measurement IDs for this install (see MetaIds).
  static Future<void> recordAdIds(
    String installId, {
    String? anonId,
    String? adId,
  }) async {
    await sb.rpc(
      'record_ad_ids',
      params: {'p_install_id': installId, 'p_fb_anon_id': anonId, 'p_ad_id': adId},
    );
  }

  /// Phone details Google Ads needs for app measurement.
  static Future<void> recordDeviceInfo(
    String installId, {
    required String appVersion,
    required String os,
    required String model,
    required String build,
    required String locale,
  }) async {
    await sb.rpc(
      'record_device_info',
      params: {
        'p_install_id': installId,
        'p_app_version': appVersion,
        'p_os_version': os,
        'p_model': model,
        'p_build': build,
        'p_locale': locale,
      },
    );
  }

  static Future<void> recordNotifStatus(String installId, String status) async {
    await sb.rpc(
      'record_notif_status',
      params: {'p_install_id': installId, 'p_status': status},
    );
  }

  static Future<void> registerPushToken(String installId, String token) async {
    await sb.rpc(
      'register_push_token',
      params: {'p_install_id': installId, 'p_token': token},
    );
  }

  static Future<void> pushOpened(String messageId, String installId) async {
    await sb.rpc(
      'push_opened',
      params: {'p_message_id': messageId, 'p_install_id': installId},
    );
  }

  static Future<void> attributeUser(String installId) async {
    await sb.rpc('attribute_user', params: {'p_install_id': installId});
  }

  static Future<void> logEvent(
    String installId,
    String event, {
    String? contentId,
    String? viewId,
  }) async {
    try {
      await sb.rpc(
        'log_event',
        params: {
          'p_install_id': installId,
          'p_event': event,
          'p_content_id': contentId,
          'p_view_id': viewId,
        },
      );
    } catch (_) {
      // Analytics must never break the app.
    }
  }

  static Future<void> saveConsent(String version) async {
    final uid = sb.auth.currentUser?.id;
    if (uid == null) return;
    await sb.from('consents').insert({
      'user_id': uid,
      'policy_version': version,
    });
  }

  // ---------------------------------------------------------------- content
  /// [search] matches a post's title, caption or channel name. The database
  /// still applies the usual visibility rules, so search never shows a user
  /// anything they couldn't already open.
  static Future<List<Post>> explore(
    String tab, {
    int offset = 0,
    String? search,
  }) async {
    final term = search?.trim();
    final rows = await sb
        .rpc(
          'explore',
          params: {
            'p_tab': tab,
            'p_limit': 30,
            'p_offset': offset,
            if (term != null && term.isNotEmpty) 'p_search': term,
          },
        )
        .select(Post.select);
    return (rows as List)
        .map((e) => Post.fromJson(e as Map<String, dynamic>))
        .where((p) => !Blocks.has(p.channelId))
        .toList();
  }

  static Future<List<Post>> feed({DateTime? before}) async {
    final rows = await sb
        .rpc(
          'feed',
          params: {
            'p_before': before?.toUtc().toIso8601String(),
            'p_limit': 30,
          },
        )
        .select(Post.select);
    return (rows as List)
        .map((e) => Post.fromJson(e as Map<String, dynamic>))
        .where((p) => !Blocks.has(p.channelId))
        .toList();
  }

  /// Identical reads still loading share one network call (see InFlight).
  static final _inflight = InFlight();
  static String get _uid => sb.auth.currentUser?.id ?? '';

  static Future<List<Post>> channelPosts(
    String channelId, {
    DateTime? before,
  }) => _inflight.run(
    'channel_posts|$_uid|$channelId|${before?.toUtc().toIso8601String()}',
    () => _channelPosts(channelId, before: before),
  );

  static Future<List<Post>> _channelPosts(
    String channelId, {
    DateTime? before,
  }) async {
    final rows = await sb
        .rpc(
          'channel_posts',
          params: {
            'p_channel_id': channelId,
            'p_before': before?.toUtc().toIso8601String(),
            'p_limit': 50,
          },
        )
        .select(Post.select);
    return (rows as List)
        .map((e) => Post.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  static Future<Post?> post(String id) =>
      _inflight.run('post|$_uid|$id', () => _post(id));

  static Future<Post?> _post(String id) async {
    final row = await sb
        .from('posts')
        .select(Post.select)
        .eq('id', id)
        .maybeSingle();
    return row == null ? null : Post.fromJson(row);
  }

  /// Other posts by the same uploader ("More from this creator"). The
  /// database still decides what this user may see (audience, approval).
  static Future<List<Post>> moreFromCreator(Post post) async {
    // No published_at filter here: the database already hides scheduled
    // posts by its own clock, and a phone with a wrong clock must not decide
    // what is visible.
    var q = sb
        .from('posts')
        .select(Post.select)
        .eq('status', 'published')
        .neq('id', post.id);
    q = post.createdBy != null
        ? q.eq('created_by', post.createdBy!)
        : q.eq('channel_id', post.channelId);
    final rows = await q.order('published_at', ascending: false).limit(30);
    return rows.map(Post.fromJson).toList();
  }

  static const _channelSelect =
      'id, name, description, category, icon_url, members_count, review_status, created_by, created_at, channel_folders(count)';

  /// sort: trending | latest | top
  static Future<List<Channel>> channels({
    String sort = 'trending',
    String? search,
  }) async {
    var q = sb
        .from('channels')
        .select(_channelSelect)
        .eq('review_status', 'approved')
        .eq('status', 'published');
    if (search != null && search.trim().isNotEmpty) {
      // Commas/parentheses/wildcards would break the filter syntax.
      final term = search.trim().replaceAll(RegExp(r'[,()%_*\\]'), ' ').trim();
      if (term.isNotEmpty) {
        q = q.or(
          'name.ilike.%$term%,description.ilike.%$term%,category.ilike.%$term%',
        );
      }
    }
    final column = switch (sort) {
      'latest' => 'created_at',
      'top' => 'rating',
      _ => 'members_count',
    };
    final rows = await q.order(column, ascending: false).limit(100);
    return rows.map(Channel.fromJson).where((c) => !Blocks.has(c.id)).toList();
  }

  static Future<Channel?> channel(String id) =>
      _inflight.run('channel|$_uid|$id', () => _channel(id));

  static Future<Channel?> _channel(String id) async {
    final row = await sb
        .from('channels')
        .select(_channelSelect)
        .eq('id', id)
        .maybeSingle();
    return row == null ? null : Channel.fromJson(row);
  }

  static Future<List<Channel>> myCreatedChannels() async {
    final uid = sb.auth.currentUser?.id;
    if (uid == null) return [];
    final rows = await sb
        .from('channels')
        .select(_channelSelect)
        .eq('created_by', uid)
        .order('created_at', ascending: false);
    return rows.map(Channel.fromJson).toList();
  }

  static Future<Set<String>> joinedChannelIds() async {
    final uid = sb.auth.currentUser?.id;
    if (uid == null) return {};
    final rows = await sb
        .from('channel_members')
        .select('channel_id')
        .eq('user_id', uid);
    return rows.map((r) => r['channel_id'] as String).toSet();
  }

  static Future<List<Channel>> joinedChannels() async {
    final ids = await joinedChannelIds();
    if (ids.isEmpty) return [];
    final rows = await sb
        .from('channels')
        .select(_channelSelect)
        .inFilter('id', ids.toList())
        .order('name', ascending: true);
    return rows.map(Channel.fromJson).toList();
  }

  static Future<void> join(String channelId) async {
    await sb.from('channel_members').insert({
      'channel_id': channelId,
      'user_id': sb.auth.currentUser!.id,
    });
  }

  static Future<void> leave(String channelId) async {
    await sb
        .from('channel_members')
        .delete()
        .eq('channel_id', channelId)
        .eq('user_id', sb.auth.currentUser!.id);
  }

  static Future<List<Folder>> folders(String channelId) async {
    final rows = await sb
        .from('channel_folders')
        .select('id, name')
        .eq('channel_id', channelId)
        .order('position', ascending: true);
    return rows
        .map((r) => Folder(r['id'] as String, r['name'] as String))
        .toList();
  }

  /// Short-lived link to play a media file. The storage rules refuse it unless
  /// the post is visible to the user and the item is free or they're premium.
  static Future<String> mediaUrl(String key) =>
      sb.storage.from('media').createSignedUrl(key, 60 * 60);

  /// Short-lived, adaptive-quality (HLS) playback link for a Bunny-backed
  /// video item. The Edge Function enforces the same visibility/premium
  /// rule as [mediaUrl] -- it refuses just like the storage signed URL would.
  ///
  /// With [trailer] it signs the item's preview instead of the full video;
  /// the database applies the (looser) trailer rule for that.
  static Future<String> bunnyStreamUrl(
    String itemId, {
    bool trailer = false,
  }) async {
    final res = await sb.functions.invoke(
      'bunny-stream-url',
      body: {'item_id': itemId, if (trailer) 'kind': 'trailer'},
    );
    final url = (res.data as Map?)?['url'] as String?;
    if (url == null) throw StateError('This video is not available right now.');
    return url;
  }

  // ---------------------------------------------------------------- creators
  static Future<String> uploadChannelIcon(
    Uint8List bytes,
    String ext,
    String mime,
  ) async {
    final key = 'channels/${sb.auth.currentUser!.id}/${_uuid.v4()}.$ext';
    await sb.storage
        .from('public')
        .uploadBinary(key, bytes, fileOptions: FileOptions(contentType: mime));
    return sb.storage.from('public').getPublicUrl(key);
  }

  /// The creator changes their channel's photo (the database only lets the
  /// creator or an admin change it).
  static Future<void> updateChannelIcon(
    String channelId,
    String iconUrl,
  ) async {
    await sb.from('channels').update({'icon_url': iconUrl}).eq('id', channelId);
  }

  static Future<Channel> createChannel({
    required String name,
    String? description,
    String? category,
    String? iconUrl,
  }) async {
    final row = await sb
        .from('channels')
        .insert({
          'name': name,
          'description': description,
          'category': category,
          'icon_url': iconUrl,
        })
        .select(_channelSelect)
        .single();
    return Channel.fromJson(row);
  }

  static Future<Folder> createChannelFolder(
    String channelId,
    String name,
    int position,
  ) async {
    final row = await sb
        .from('channel_folders')
        .insert({'channel_id': channelId, 'name': name, 'position': position})
        .select('id, name')
        .single();
    return Folder(row['id'] as String, row['name'] as String);
  }

  static Future<String> createPost(
    String channelId,
    String title,
    String? caption, {
    String? folderId,
  }) async {
    final row = await sb
        .from('posts')
        .insert({
          'channel_id': channelId,
          'folder_id': folderId,
          'title': title,
          'caption': caption,
          'status': 'published',
        })
        .select('id')
        .single();
    return row['id'] as String;
  }

  static Future<void> addPostItem({
    required String postId,
    required int position,
    required String kind,
    required Uint8List bytes,
    required String ext,
    required String mime,
    Uint8List? thumbnail,
    Uint8List? trailerBytes,
    String? trailerExt,
    String? trailerMime,
  }) async {
    final id = _uuid.v4();
    final mediaKey = 'posts/$postId/$id.$ext';
    await sb.storage
        .from('media')
        .uploadBinary(
          mediaKey,
          bytes,
          fileOptions: FileOptions(contentType: mime),
        );
    String? thumbKey;
    if (thumbnail != null) {
      thumbKey = 'thumbs/$postId/$id.jpg';
      await sb.storage
          .from('public')
          .uploadBinary(
            thumbKey,
            thumbnail,
            fileOptions: const FileOptions(contentType: 'image/jpeg'),
          );
    }
    String? trailerKey;
    if (trailerBytes != null) {
      trailerKey = 'posts/$postId/$id-trailer.${trailerExt ?? 'mp4'}';
      await sb.storage
          .from('media')
          .uploadBinary(
            trailerKey,
            trailerBytes,
            fileOptions: FileOptions(contentType: trailerMime ?? 'video/mp4'),
          );
    }
    await sb.from('post_items').insert({
      'post_id': postId,
      'position': position,
      'kind': kind,
      'media_key': mediaKey,
      'thumb_key': thumbKey,
      'trailer_key': trailerKey,
      'processing_status': 'ready',
    });
  }

  /// Starts a Bunny Stream video for a channel the caller may post in (their
  /// own approved channel, or any channel for admin) and returns the
  /// short-lived, video-scoped upload credential.
  static Future<Map<String, dynamic>> bunnyStreamCreate(
    String channelId,
    String title,
  ) async {
    final res = await sb.functions.invoke(
      'bunny-stream-create',
      body: {'title': title, 'channel_id': channelId},
    );
    final data = res.data as Map?;
    if (data == null || data['error'] != null) {
      throw StateError(
        (data?['error'] as String?) ?? 'Could not start the video upload',
      );
    }
    return Map<String, dynamic>.from(data);
  }

  /// Checks a Bunny-backed item's encoding status: 'ready' | 'processing' | 'failed'.
  static Future<String> checkBunnyEncoding(String itemId) async {
    final res = await sb.functions.invoke(
      'bunny-stream-status',
      body: {'item_id': itemId},
    );
    final data = res.data as Map?;
    if (data == null || data['error'] != null) {
      throw StateError((data?['error'] as String?) ?? 'Could not check encoding');
    }
    return data['status'] as String;
  }

  /// Posts a video straight to Bunny Stream -- no 50 MB cap, since the bytes
  /// go from the phone to Bunny directly over TUS, never through our server.
  /// Thumbnail and trailer (if any) still go to Supabase Storage, same as
  /// [addPostItem]. The item starts 'pending'; the caller is expected to
  /// follow up with [checkBunnyEncoding] until it's 'ready'.
  static Future<String> addBunnyPostItem({
    required String channelId,
    required String postId,
    required int position,
    required String videoPath,
    required String videoName,
    required String videoMime,
    Uint8List? thumbnail,
    Uint8List? trailerBytes,
    String? trailerExt,
    String? trailerMime,
    void Function(double percent)? onProgress,
  }) async {
    final auth = await bunnyStreamCreate(channelId, videoName);

    final client = TusClient(XFile(videoPath), maxChunkSize: 10 * 1024 * 1024);
    await client.upload(
      uri: Uri.parse('https://video.bunnycdn.com/tusupload'),
      headers: {
        'AuthorizationSignature': auth['authorizationSignature'] as String,
        'AuthorizationExpire': auth['authorizationExpire'].toString(),
        'VideoId': auth['videoId'] as String,
        'LibraryId': auth['libraryId'] as String,
      },
      metadata: {'filetype': videoMime, 'title': videoName},
      onProgress: onProgress == null
          ? null
          : (percent, _) => onProgress(percent),
    );

    final id = _uuid.v4();
    String? thumbKey;
    if (thumbnail != null) {
      thumbKey = 'thumbs/$postId/$id.jpg';
      await sb.storage
          .from('public')
          .uploadBinary(
            thumbKey,
            thumbnail,
            fileOptions: const FileOptions(contentType: 'image/jpeg'),
          );
    }
    String? trailerKey;
    if (trailerBytes != null) {
      trailerKey = 'posts/$postId/$id-trailer.${trailerExt ?? 'mp4'}';
      await sb.storage
          .from('media')
          .uploadBinary(
            trailerKey,
            trailerBytes,
            fileOptions: FileOptions(contentType: trailerMime ?? 'video/mp4'),
          );
    }
    final row = await sb
        .from('post_items')
        .insert({
          'post_id': postId,
          'position': position,
          'kind': 'video',
          'bunny_video_id': auth['videoId'],
          'thumb_key': thumbKey,
          'trailer_key': trailerKey,
          'processing_status': 'pending',
        })
        .select('id')
        .single();
    return row['id'] as String;
  }

  static Future<void> deletePost(String postId) async {
    await sb.from('posts').delete().eq('id', postId);
  }

  // ---------------------------------------------------------------- plans
  static Future<List<Plan>> plans() async {
    final rows = await sb
        .from('plans')
        .select()
        .eq('active', true)
        .order('position', ascending: true);
    return rows.map(Plan.fromJson).toList();
  }

  static Future<void> requestPlan(String planId) async {
    await sb.from('plan_requests').insert({'plan_id': planId});
  }

  // ---------------------------------------------------------------- payments
  /// Server creates (or reuses) the order; the amount comes from the plans table.
  static Future<Map<String, dynamic>> createPaymentOrder(String planId) async {
    final res = await sb.rpc(
      'create_payment_order',
      params: {'p_plan_id': planId},
    );
    return Map<String, dynamic>.from(res as Map);
  }

  /// Sends the UPI app's raw answer; the server decides what it means.
  /// Play build: keep Google's transaction token with the order so the server
  /// can report the payment to Google Play once it is approved.
  static Future<void> attachPlayToken(String orderId, String token) async {
    await sb.rpc(
      'attach_play_token',
      params: {'p_order_id': orderId, 'p_token': token},
    );
  }

  /// Report a post or channel to the Flixvault team.
  static Future<void> reportContent({
    String? postId,
    String? channelId,
    required String reason,
    String? details,
  }) async {
    await sb.rpc(
      'report_content_in_app',
      params: {
        'p_post_id': postId,
        'p_channel_id': channelId,
        'p_reason': reason,
        'p_details': details,
      },
    );
  }

  static Future<Map<String, dynamic>> reportPaymentResult(
    String orderId,
    String raw,
  ) async {
    final res = await sb.rpc(
      'report_payment_result',
      params: {'p_order_id': orderId, 'p_raw': raw},
    );
    return Map<String, dynamic>.from(res as Map);
  }

  static Future<PaymentOrder?> paymentOrder(String orderId) async {
    final row = await sb
        .from('payment_orders')
        .select(PaymentOrder.select)
        .eq('id', orderId)
        .maybeSingle();
    return row == null ? null : PaymentOrder.fromJson(row);
  }

  static Future<List<PaymentOrder>> paymentHistory() async {
    final rows = await sb
        .from('payment_orders')
        .select(PaymentOrder.select)
        .order('created_at', ascending: false)
        .limit(100);
    return rows.map(PaymentOrder.fromJson).toList();
  }

  // ---------------------------------------------------------------- cloud
  static Future<List<CloudFile>> cloudFiles(String? parentId) async {
    var q = sb.from('cloud_files').select();
    q = parentId == null
        ? q.isFilter('parent_id', null)
        : q.eq('parent_id', parentId);
    final rows = await q
        .order('is_folder', ascending: false)
        .order('name', ascending: true);
    return rows.map(CloudFile.fromJson).toList();
  }

  static Future<void> createFolder(String? parentId, String name) async {
    await sb.from('cloud_files').insert({
      'parent_id': parentId,
      'name': name,
      'is_folder': true,
    });
  }

  /// Uploads a personal cloud file to Bunny Storage (the Edge Function holds
  /// the storage zone's password; the phone never sees it) and records it.
  static Future<void> uploadCloudFile(
    String? parentId,
    String name,
    Uint8List bytes,
    String? mime,
  ) async {
    final res = await sb.functions.invoke(
      'cloud-upload',
      method: HttpMethod.post,
      body: bytes,
      headers: {
        'Content-Type': 'application/octet-stream',
        'X-File-Name': Uri.encodeComponent(name),
        'X-Parent-Id': ?parentId,
        'X-File-Mime': ?mime,
      },
    );
    if (res.status != 200) {
      throw Exception((res.data as Map?)?['error'] ?? 'Upload failed');
    }
  }

  /// Short-lived link to download a cloud file. Bunny-backed files are
  /// signed by the cloud-download-url Edge Function; older, Supabase-stored
  /// files keep using the storage bucket's own signed URL.
  static Future<String> cloudUrl(CloudFile f) async {
    if (f.isBunnyBacked) {
      final res = await sb.functions.invoke(
        'cloud-download-url',
        body: {'file_id': f.id},
      );
      final url = (res.data as Map?)?['url'] as String?;
      if (url == null) throw StateError('This file is not available right now.');
      return url;
    }
    return sb.storage.from('cloud').createSignedUrl(f.storageKey!, 60 * 60);
  }

  static Future<void> renameCloudFile(String id, String name) async {
    await sb.from('cloud_files').update({'name': name}).eq('id', id);
  }

  static Future<void> deleteCloudFile(CloudFile f) async {
    final keys = f.isFolder
        ? ((await sb.rpc(
            'cloud_folder_keys',
            params: {'p_folder_id': f.id},
          )) as List).cast<String>()
        : (f.storageKey == null ? const <String>[] : [f.storageKey!]);
    for (var i = 0; i < keys.length; i += 100) {
      await sb.storage
          .from('cloud')
          .remove(
            keys.sublist(i, i + 100 > keys.length ? keys.length : i + 100),
          );
    }
    final bunnyPaths = f.isFolder
        ? ((await sb.rpc(
            'cloud_folder_bunny_paths',
            params: {'p_folder_id': f.id},
          )) as List).cast<String>()
        : (f.bunnyPath == null ? const <String>[] : [f.bunnyPath!]);
    if (bunnyPaths.isNotEmpty) {
      await sb.functions.invoke(
        'cloud-delete',
        body: {'paths': bunnyPaths},
      );
    }
    await sb.from('cloud_files').delete().eq('id', f.id);
  }

  // ---------------------------------------------------------------- profile
  static Future<void> updateName(String name) async {
    await sb
        .from('profiles')
        .update({'display_name': name})
        .eq('id', sb.auth.currentUser!.id);
  }

  static Future<void> deleteAccount() async {
    final res = await sb.functions.invoke(
      'delete-account',
      method: HttpMethod.post,
    );
    if (res.status != 200) {
      throw Exception(
        (res.data as Map?)?['error'] ?? 'Could not delete account',
      );
    }
  }
}

/// Turns database/storage errors into short messages for people.
String friendlyError(Object e) {
  if (e is StateError) return e.message;
  final text = e is PostgrestException
      ? e.message
      : e is StorageException
      ? e.message
      : e is AuthException
      ? e.message
      : e.toString();
  if (text.contains('3 channels waiting')) {
    return 'You already have 3 channels waiting for approval.';
  }
  if (text.contains('an active plan is required to create a channel')) {
    return 'Creating a channel needs a Premium plan.';
  }
  if (text.contains('quota')) return 'Not enough storage space left.';
  if (text.contains('plan_requests_one_open')) {
    return 'You already have a plan request waiting.';
  }
  if (text.contains('row-level security') ||
      text.contains('Unauthorized') ||
      text.contains('403')) {
    return "You don't have access to this.";
  }
  if (text.contains('login required')) return 'Please log in first.';
  if (text.contains('payments are not available')) {
    return 'Payments are not available right now.';
  }
  if (text.contains('Email not confirmed')) {
    return 'Please confirm your email first: open the link we sent you.';
  }
  if (text.contains('rate limit')) {
    return 'Too many emails were sent. Please try again in an hour.';
  }
  if (text.contains('Invalid login credentials')) {
    return 'Wrong email or password.';
  }
  if (text.contains('SocketException') ||
      text.contains('Failed host lookup') ||
      text.contains('ClientException')) {
    return 'No internet connection.';
  }
  return text;
}
