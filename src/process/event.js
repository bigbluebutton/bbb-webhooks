import { newLogger } from '../common/logger.js';
import IDMapping from '../db/redis/id-mapping.js';
import UserMapping from '../db/redis/user-mapping.js';

const logger = newLogger('webhook-event');

export default class WebhooksEvent {
  // List of system-defined user IDs that should be ignored. This is a BBB thing.
  static USER_ID_IGNORELIST = [
    "not-used"
  ];

  // Messages whose header.userId is the requester, not the affected user
  static BODY_USER_ID_EVENTS = [
    "UserRoleChangedEvtMsg",
  ];

  static OUTPUT_EVENTS = [
    "meeting-created",
    "meeting-ended",
    "meeting-recording-started",
    "meeting-recording-stopped",
    "meeting-recording-unhandled",
    "meeting-screenshare-started",
    "meeting-screenshare-stopped",
    "meeting-presentation-changed",
    "meeting-room-configured",
    "user-joined",
    "user-left",
    "user-audio-voice-enabled",
    "user-audio-voice-disabled",
    "user-audio-muted",
    "user-audio-unmuted",
    "user-audio-unhandled",
    "user-cam-broadcast-start",
    "user-cam-broadcast-end",
    "user-presenter-assigned",
    "user-presenter-unassigned",
    "user-emoji-changed",
    "user-raise-hand-changed",
    "user-role-changed",
    "transcript-updated",
    "chat-group-message-sent",
    "rap-published",
    "rap-unpublished",
    "rap-deleted",
    "pad-content",
    "rap-archive-started",
    "rap-archive-ended",
    "rap-sanity-started",
    "rap-sanity-ended",
    "rap-post-archive-started",
    "rap-post-archive-ended",
    "rap-process-started",
    "rap-process-ended",
    "rap-post-process-started",
    "rap-post-process-ended",
    "rap-publish-started",
    "rap-publish-ended",
    "rap-post-publish-started",
    "rap-post-publish-ended",
    "rap-post-events-started",
    "rap-post-events-ended",
    "poll-started",
    "poll-responded",
  ];

  static RAW = {
    MEETING_EVENTS: [
      "MeetingCreatedEvtMsg",
      "MeetingDestroyedEvtMsg",
      "ScreenshareRtmpBroadcastStartedEvtMsg",
      "ScreenshareRtmpBroadcastStoppedEvtMsg",
      "SetCurrentPresentationEvtMsg",
      "RecordingStatusChangedEvtMsg",
      "RoomConfiguredEvtMsg",
    ],
    USER_EVENTS: [
      "UserJoinedMeetingEvtMsg",
      "UserLeftMeetingEvtMsg",
      "UserMutedVoiceEvtMsg",
      "UserJoinedVoiceConfToClientEvtMsg",
      "UserLeftVoiceConfToClientEvtMsg",
      "PresenterAssignedEvtMsg",
      "PresenterUnassignedEvtMsg",
      "UserBroadcastCamStartedEvtMsg",
      "UserBroadcastCamStoppedEvtMsg",
      "UserEmojiChangedEvtMsg",
      "UserReactionEmojiChangedEvtMsg",
      "UserRoleChangedEvtMsg",
      // 2.7+
      "UserRaiseHandChangedEvtMsg",
    ],
    CHAT_EVENTS: [
      "GroupChatMessageBroadcastEvtMsg",
    ],
    RAP_EVENTS: [
      "PublishedRecordingSysMsg",
      "UnpublishedRecordingSysMsg",
      "DeletedRecordingSysMsg",
    ],
    COMP_RAP_EVENTS: [
      "archive_started",
      "archive_ended",
      "sanity_started",
      "sanity_ended",
      "post_archive_started",
      "post_archive_ended",
      "process_started",
      "process_ended",
      "post_process_started",
      "post_process_ended",
      "publish_started",
      "publish_ended",
      "post_publish_started",
      "post_publish_ended",
      "post_events_started",
      "post_events_ended",
      "published",
      "unpublished",
      "deleted",
    ],
    PAD_EVENTS: [
      "PadContentEvtMsg"
    ],
    POLL_EVENTS: [
      "PollStartedEvtMsg",
      "UserRespondedToPollRespMsg",
    ],
    TRANSCRIPT_EVENTS: [
      "TranscriptUpdatedEvtMsg"
    ]
  }

  constructor(inputEvent) {
    this.inputEvent = inputEvent;
    this.outputEvent = this.map();
  }

  // Map internal message based on it's type
  map() {
    if (this.inputEvent) {
      if (this.mappedEvent(this.inputEvent, WebhooksEvent.RAW.MEETING_EVENTS)) {
        this.meetingTemplate(this.inputEvent);
      } else if (this.mappedEvent(this.inputEvent, WebhooksEvent.RAW.USER_EVENTS)) {
        this.userTemplate(this.inputEvent);
      } else if (this.mappedEvent(this.inputEvent, WebhooksEvent.RAW.CHAT_EVENTS)) {
        this.chatTemplate(this.inputEvent);
      } else if (this.mappedEvent(this.inputEvent, WebhooksEvent.RAW.RAP_EVENTS)) {
        this.rapTemplate(this.inputEvent);
      } else if (this.mappedEvent(this.inputEvent, WebhooksEvent.RAW.COMP_RAP_EVENTS)) {
        this.compRapTemplate(this.inputEvent);
      } else if (this.mappedEvent(this.inputEvent, WebhooksEvent.RAW.PAD_EVENTS)) {
        this.padTemplate(this.inputEvent);
      } else if (this.mappedEvent(this.inputEvent, WebhooksEvent.RAW.POLL_EVENTS)) {
        this.pollTemplate(this.inputEvent);
      } else if (this.mappedEvent(this.inputEvent, WebhooksEvent.RAW.TRANSCRIPT_EVENTS)) {
        this.transcriptTemplate(this.inputEvent);
      } else if (this.mappedEvent(this.inputEvent, WebhooksEvent.OUTPUT_EVENTS)) {
        // Check if input is already a mapped event and return it
        this.outputEvent = this.inputEvent;
      } else {
        this.outputEvent = null;
      }

      if (this.outputEvent) {
        logger.debug('output event mapped', { event: this.outputEvent });
      }

      return this.outputEvent;
    }

    logger.warn('invalid input event', { event: this.inputEvent });

    return null;
  }

  /**
   * _extractIntMeetingID - Extract the internal meeting ID from mapped or raw events.
   * @param {object} message - A mapped or raw event object.
   * @returns {string} - The internal meeting ID.
   * @private
   */
  _extractIntMeetingID(message) {
    // Mapped events
    return message?.data?.attributes?.meeting["internal-meeting-id"]
      // Raw messages from BBB
      || message?.envelope?.routing?.meetingId
      || message?.header?.body?.meetingId
      || message?.core?.body?.props?.meetingProp?.intId
      || message?.core?.body?.meetingId
      || message?.core?.header?.meetingId
      // RAP events
      || message?.core?.body?.internalMeetingId
      || message?.core?.body?.recordId
      || message?.core?.body?.meeting_id
      || message?.payload?.meeting_id
  }

  /**
   * _extractIntUserID - Extract the internal user ID from mapped or raw events.
   * @param {object} message - A mapped or raw event object.
   * @returns {string} - The internal user ID.
   * @private
   */
  _extractIntUserID(message) {
    // Check if the user ID is in the ignore list - return null if it is,
    // otherwise return the user ID
    const safeUserId = (uid) => {
      if (!uid || WebhooksEvent.USER_ID_IGNORELIST.includes(uid)) return null;
      return uid;
    }

    if (WebhooksEvent.BODY_USER_ID_EVENTS.includes(message?.core?.header?.name)) {
      return safeUserId(message?.core?.body?.userId);
    }

    // Mapped events
    return safeUserId(message?.data?.attributes?.user["internal-user-id"])
      // Raw messages from BBB
      || safeUserId(message?.core?.header?.userId)
      || safeUserId(message?.core?.body?.userId)
  }

  mappedEvent(messageObj, events) {
    return events.some(event => {
      if (messageObj?.header?.name === event) {
        return true;
      }

      if (messageObj?.envelope?.name === event) {
        return true;
      }

      if (messageObj?.data?.id === event) {
        return true;
      }

      return false;
    });
  }

  // Map internal to external message for meeting information
  meetingTemplate(messageObj) {
    const props = messageObj.core.body.props;
    const meetingId = this._extractIntMeetingID(messageObj);
    this.outputEvent = {
      data: {
        "type": "event",
        "id": this.mapInternalMessage(messageObj),
        "attributes":{
          "meeting":{
            "internal-meeting-id": meetingId,
            "external-meeting-id": IDMapping.get().getExternalMeetingID(meetingId)
          }
        },
        "event":{
          "ts": Date.now()
        }
      }
    }

    switch (messageObj.envelope.name) {
      case "MeetingCreatedEvtMsg":
        this.outputEvent.data.attributes = {
          "meeting":{
            "internal-meeting-id": props.meetingProp.intId,
            "external-meeting-id": props.meetingProp.extId,
            "name": props.meetingProp.name,
            "is-breakout": props.meetingProp.isBreakout,
            "parent-id": props.breakoutProps.parentId,
            "duration": props.durationProps.duration,
            "create-time": props.durationProps.createdTime,
            "create-date": props.durationProps.createdDate,
            "moderator-pass": props.password.moderatorPass,
            "viewer-pass": props.password.viewerPass,
            "record": props.recordProp.record,
            "voice-conf": props.voiceProp.voiceConf,
            "dial-number": props.voiceProp.dialNumber,
            "max-users": props.usersProp.maxUsers,
            "metadata": props.metadataProp.metadata,
            "audioBridge": props.meetingProp?.audioBridge,
            "cameraBridge": props.meetingProp?.cameraBridge,
            "screenShareBridge": props.meetingProp?.screenShareBridge,
          }
        };
        break;

      case "SetCurrentPresentationEvtMsg":
        this.outputEvent.data.attributes = {
          "meeting":{
            "internal-meeting-id": meetingId,
            "external-meeting-id": IDMapping.get().getExternalMeetingID(meetingId),
            "presentation-id": messageObj.core.body.presentationId
          }
        };
        break;

      case "ScreenshareRtmpBroadcastStartedEvtMsg": {
        let userId = this._extractIntUserID(messageObj);

        if (!userId) {
          // User ID info is pulled from the presenter mapping because the
          // RPC does not carry user ID info in BBB < 3.0.11
          const presenter = UserMapping.get().getMeetingPresenter(meetingId);
          userId = presenter.internalUserID;
        }

        this.outputEvent.data.attributes = {
          ...this.outputEvent.data.attributes,
          user: {
            "internal-user-id": userId,
            "external-user-id": UserMapping.get().getExternalUserID(userId),
          }
        };
        break;
      }
      case "ScreenshareRtmpBroadcastStoppedEvtMsg": {
        let userId = this._extractIntUserID(messageObj);

        if (!userId) {
          // User ID info is pulled from the owner mapping because the
          // RPC does not carry user ID info in BBB < 3.0.11
          const owner = UserMapping.get().getMeetingScreenShareOwner(meetingId);
          userId = owner.internalUserID;
        }

        this.outputEvent.data.attributes = {
          ...this.outputEvent.data.attributes,
          user:{
            "internal-user-id": userId,
            "external-user-id": UserMapping.get().getExternalUserID(userId),
          }
        };

        break;
      }

      case "RoomConfiguredEvtMsg": {
        const { roomMode, settings, setBy, setOn } = messageObj.core.body;
        // settings is passed through as akka sends it: the room's lockSettings,
        // usersPolicies and voiceSettings once the mode is applied, and its
        // roomConfig (the room's features, true = allowed) when the server
        // sends it; older servers do not, so it is absent rather than empty
        this.outputEvent.data.attributes["room-mode"] = {
          "mode": roomMode,
          "settings": settings,
          "set-by": {
            "internal-user-id": setBy,
            "external-user-id": UserMapping.get().getExternalUserID(setBy) || "",
          },
          "set-on": setOn,
        };
        break;
      }

      default: return;
    }
  }

  handleUserMutedVoice(message) {
    try {
      const { body } = message.core;
      const muted = body.muted;

      if (muted === true) return "user-audio-muted";
      if (muted === false) return "user-audio-unmuted";
      return "user-audio-unhandled";
    } catch (error) {
      logger.error('error handling user muted voice', error);
      return "user-audio-unhandled";
    }
  }

  // Map internal to external message for user information
  userTemplate(messageObj) {
    const msgBody = messageObj.core.body;
    const joinRequestMetadata = msgBody.joinRequestMetadata || {};
    const userId = this._extractIntUserID(messageObj);
    const extId = UserMapping.get().getExternalUserID(userId) || msgBody.extId || "";
    const meetingId = this._extractIntMeetingID(messageObj);
    this.outputEvent = {
      data: {
        "type": "event",
        "id": this.mapInternalMessage(messageObj),
        "attributes":{
          "meeting":{
            "internal-meeting-id": meetingId,
            "external-meeting-id": IDMapping.get().getExternalMeetingID(meetingId)
          },
          "user":{
            "internal-user-id": userId,
            "external-user-id": extId,
            "name": msgBody.name,
            "role": msgBody.role,
            "presenter": msgBody.presenter,
            // ip-address until session-token: fields in msgBody are for backwards compatibility
            "ip-address": joinRequestMetadata?.ipAddress || msgBody?.ipAddress,
            "user-agent": joinRequestMetadata?.userAgent || msgBody?.userAgent,
            "referer": joinRequestMetadata?.referer || msgBody?.referer,
            "session-token": joinRequestMetadata?.sessionToken || msgBody?.sessionToken,
            // All variations of user data nomenclature in UserJoinedMeetingEvtMsg
            // as they keep changing the field name
            "userdata": msgBody?.userdata || msgBody?.userMetadata || msgBody?.userCustomData,
            "stream": msgBody.stream
          }
        },
        "event":{
          "ts": Date.now()
        }
      }
    };

    switch (this.outputEvent.data.id) {
      case "user-audio-voice-enabled":
        this.outputEvent.data["attributes"]["user"]["listening-only"] = msgBody.listenOnly;
        this.outputEvent.data["attributes"]["user"]["sharing-mic"] = !msgBody.listenOnly;
        this.outputEvent.data["attributes"]["user"]["muted"] = msgBody.muted;
        break;
      case "user-audio-voice-disabled":
        this.outputEvent.data["attributes"]["user"]["listening-only"] = false;
        this.outputEvent.data["attributes"]["user"]["sharing-mic"] = false;
        this.outputEvent.data["attributes"]["user"]["muted"] = true;
        break;
      case "user-audio-muted":
      case "user-audio-unmuted":
        this.outputEvent.data["attributes"]["user"]["muted"] = msgBody.muted;
        break;
      case "user-emoji-changed": {
        const emoji = msgBody.emoji || msgBody.reactionEmoji || "none";
        this.outputEvent.data["attributes"]["user"]["emoji"] = emoji;
        break;
      }
      case "user-raise-hand-changed": {
        this.outputEvent.data["attributes"]["user"]["raise-hand"] = msgBody.raiseHand;
        break;
      }
      case "user-role-changed": {
        this.outputEvent.data["attributes"]["user"]["changed-by"] = {
          "internal-user-id": msgBody.changedBy,
          "external-user-id": UserMapping.get().getExternalUserID(msgBody.changedBy) || "",
        };
        break;
      }
      case "user-joined":
      case "user-left": {
        const guest = msgBody.guest ?? UserMapping.get().isGuest(userId);
        this.outputEvent.data["attributes"]["user"]["guest"] = typeof guest === 'boolean'
          ? guest
          : guest === 'true';
        break;
      }
      default:
        break;
    }
  }

  // Map internal to external message for chat information
  chatTemplate(messageObj) {
    const { body } = messageObj.core;
    const userId = this._extractIntUserID(messageObj);
    const meetingId = this._extractIntMeetingID(messageObj);
    // Ignore private chats
    if (body.chatId !== 'MAIN-PUBLIC-GROUP-CHAT') return;

    this.outputEvent = {
      data: {
        "type": "event",
        "id": this.mapInternalMessage(messageObj),
        "attributes":{
          "meeting":{
            "internal-meeting-id": meetingId,
            "external-meeting-id": IDMapping.get().getExternalMeetingID(meetingId)
          },
          "chat-message":{
            "id": body.msg.id,
            "message": body.msg.message,
            "sender":{
              "internal-user-id": userId,
              "external-user-id": UserMapping.get().getExternalUserID(userId),
              "name": body.msg.sender.name,
              "time": body.msg.timestamp
            }
          },
          "chat-id": body.chatId
        },
        "event":{
          "ts": Date.now()
        }
      }
    };
  }

  rapTemplate(messageObj) {
    const data = messageObj.core.body;
    const meetingId = this._extractIntMeetingID(messageObj);
    this.outputEvent = {
      data: {
        "type": "event",
        "id": this.mapInternalMessage(messageObj),
        "attributes": {
          "meeting": {
            "internal-meeting-id": meetingId,
            "external-meeting-id": IDMapping.get().getExternalMeetingID(meetingId)
          },
          "record-id": data.recordId
        },
        "event": {
          "ts": Date.now()
        }
      }
    };
  }

  compRapTemplate(messageObj) {
    const data = messageObj.payload;
    const meetingId = this._extractIntMeetingID(messageObj);
    this.outputEvent = {
      data: {
        "type": "event",
        "id": this.mapInternalMessage(messageObj),
        "attributes": {
          "meeting": {
            "internal-meeting-id": meetingId,
            "external-meeting-id": data.external_meeting_id || IDMapping.get().getExternalMeetingID(meetingId)
          }
        },
        "event": {
          "ts": messageObj.header.current_time
        }
      },
    };

    if (this.outputEvent.data.id === "published" ||
        this.outputEvent.data.id === "unpublished" ||
        this.outputEvent.data.id === "deleted") {
      this.outputEvent.data.attributes["record-id"] = meetingId;
      this.outputEvent.data.attributes["format"] = data.format;
    } else {
      this.outputEvent.data.attributes["record-id"] = data.record_id;
      this.outputEvent.data.attributes["success"] = data.success;
      this.outputEvent.data.attributes["step-time"] = data.step_time;
    }

    if (this.outputEvent.data.id === "rap-archive-ended") {
      this.outputEvent.data.attributes["recorded"] = data.recorded || false;
      this.outputEvent.data.attributes["duration"] = data.duration || 0;
    }

    if (data.workflow) {
      this.outputEvent.data.attributes.workflow = data.workflow;
    }

    if (this.outputEvent.data.id === "rap-publish-ended") {
      this.outputEvent.data.attributes.recording = {
        "name": data.metadata.meetingName,
        "is-breakout": data.metadata.isBreakout,
        "start-time": data.start_time,
        "end-time": data.end_time,
        "size": data.playback.size,
        "raw-size": data.raw_size,
        "metadata": data.metadata,
        "playback": data.playback,
        "download": data.download
      }
    }

    if (this.outputEvent.data.id === "rap-post-events-ended" && data.data) {
      this.outputEvent.data.attributes.data = data.data;
    }
  }

  handleRecordingStatusChanged(message) {
    const event = "meeting-recording";
    const { core } = message;
    if (core && core.body) {
      const { recording } = core.body;
      if (typeof recording === 'boolean') {
        if (recording) return `${event}-started`;
        return `${event}-stopped`;
      }
    }
    return `${event}-unhandled`;
  }

  padTemplate(messageObj) {
    const { body } = messageObj.core;
    const meetingId = this._extractIntMeetingID(messageObj);
    this.outputEvent = {
      data: {
        "type": "event",
        "id": this.mapInternalMessage(messageObj),
        "attributes":{
          "meeting":{
            "internal-meeting-id": meetingId,
            "external-meeting-id": IDMapping.get().getExternalMeetingID(meetingId)
          },
          "pad":{
            "id": body.padId,
            "external-pad-id": body.externalId,
            "rev": body.rev,
            "start": body.start,
            "end": body.end,
            "text": body.text
          }
        },
        "event":{
          "ts": Date.now()
        }
      }
    };
  }

  pollTemplate(messageObj) {
    const { body } = messageObj.core;
    const userId = this._extractIntUserID(messageObj);
    const extId = UserMapping.get().getExternalUserID(userId) || body.extId || "";
    const pollId = body.pollId || body.poll?.id;
    const meetingId = this._extractIntMeetingID(messageObj);

    this.outputEvent = {
      data: {
        type: "event",
        id: this.mapInternalMessage(messageObj),
        attributes:{
          meeting:{
            "internal-meeting-id": meetingId,
            "external-meeting-id": IDMapping.get().getExternalMeetingID(meetingId)
          },
          user:{
            "internal-user-id": userId,
            "external-user-id": extId,
          },
          poll: {
            "id": pollId,
          }
        },
        event: {
          "ts": Date.now()
        }
      }
    };

    if (this.outputEvent.data.id === "poll-started") {
      this.outputEvent.data.attributes.poll = {
        ...this.outputEvent.data.attributes.poll,
        question: body.question,
        answers: body.poll.answers,
      };
    } else if (this.outputEvent.data.id === "poll-responded") {
      this.outputEvent.data.attributes.poll.answerIds = body.answerIds;
    }
  }

  transcriptTemplate(messageObj) {
    const { body } = messageObj.core;
    const userId = this._extractIntUserID(messageObj);
    const extId = UserMapping.get().getExternalUserID(userId) || body.extId || "";
    const meetingId = this._extractIntMeetingID(messageObj);

    this.outputEvent = {
      data: {
        "type": "event",
        "id": this.mapInternalMessage(messageObj),
        "attributes":{
          "meeting":{
            "internal-meeting-id": meetingId,
            "external-meeting-id": IDMapping.get().getExternalMeetingID(meetingId)
          },
          "user":{
            "internal-user-id": userId,
            "external-user-id": extId,
          },
          "transcript":{
            "id": body.transcriptId,
            "transcript": body.transcript,
            "locale": body.locale,
            "final": body.result
          }
        },
        "event":{
          "ts": Date.now()
        }
      }
    };
  }

  mapInternalMessage(message) {
    const name = message?.envelope?.name || message?.header?.name;

    const mappedMsg = (() => { switch (name) {
      case "MeetingCreatedEvtMsg": return "meeting-created";
      case "MeetingDestroyedEvtMsg": return "meeting-ended";
      case "RecordingStatusChangedEvtMsg": return this.handleRecordingStatusChanged(message);
      case "ScreenshareRtmpBroadcastStartedEvtMsg": return "meeting-screenshare-started";
      case "ScreenshareRtmpBroadcastStoppedEvtMsg": return "meeting-screenshare-stopped";
      case "SetCurrentPresentationEvtMsg": return "meeting-presentation-changed";
      case "RoomConfiguredEvtMsg": return "meeting-room-configured";
      case "UserJoinedMeetingEvtMsg": return "user-joined";
      case "UserLeftMeetingEvtMsg": return "user-left";
      case "UserJoinedVoiceConfToClientEvtMsg": return "user-audio-voice-enabled";
      case "UserLeftVoiceConfToClientEvtMsg": return "user-audio-voice-disabled";
      case "UserMutedVoiceEvtMsg": return this.handleUserMutedVoice(message);
      case "UserBroadcastCamStartedEvtMsg": return "user-cam-broadcast-start";
      case "UserBroadcastCamStoppedEvtMsg": return "user-cam-broadcast-end";
      case "PresenterAssignedEvtMsg": return "user-presenter-assigned";
      case "PresenterUnassignedEvtMsg": return "user-presenter-unassigned";
      case "UserEmojiChangedEvtMsg":
      case "UserReactionEmojiChangedEvtMsg": return 'user-emoji-changed';
      case "UserRaiseHandChangedEvtMsg": return "user-raise-hand-changed";
      case "UserRoleChangedEvtMsg": return "user-role-changed";
      case "TranscriptUpdatedEvtMsg": return "transcript-updated";
      case "GroupChatMessageBroadcastEvtMsg": return "chat-group-message-sent";
      case "PublishedRecordingSysMsg": return "rap-published";
      case "UnpublishedRecordingSysMsg": return "rap-unpublished";
      case "DeletedRecordingSysMsg": return "rap-deleted";
      case "PadContentEvtMsg": return "pad-content";
      case "PollStartedEvtMsg": return "poll-started";
      case "UserRespondedToPollRespMsg": return "poll-responded";
      // RAP
      case "archive_started": return "rap-archive-started";
      case "archive_ended": return "rap-archive-ended";
      case "sanity_started": return "rap-sanity-started";
      case "sanity_ended": return "rap-sanity-ended";
      case "post_archive_started": return "rap-post-archive-started";
      case "post_archive_ended": return "rap-post-archive-ended";
      case "process_started": return "rap-process-started";
      case "process_ended": return "rap-process-ended";
      case "post_process_started": return "rap-post-process-started";
      case "post_process_ended": return "rap-post-process-ended";
      case "publish_started": return "rap-publish-started";
      case "publish_ended": return "rap-publish-ended";
      case "published": return "rap-published";
      case "unpublished": return "rap-unpublished";
      case "deleted": return "rap-deleted";
      case "post_publish_started": return "rap-post-publish-started";
      case "post_publish_ended": return "rap-post-publish-ended";
      case "post_events_started": return "rap-post-events-started";
      case "post_events_ended": return "rap-post-events-ended";
    } })();

    return mappedMsg;
  }
}
