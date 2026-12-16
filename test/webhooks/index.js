import { describe, it, before, after, beforeEach, afterEach } from 'mocha';
import request from 'supertest';
import config from 'config';
import sinon from 'sinon';
import Utils from '../../src/out/webhooks/utils.js';
import responses from '../../src/out/webhooks/api/responses.js';
import Hook from '../../src/db/redis/hooks.js';
import UserMapping from '../../src/db/redis/user-mapping.js';
import IDMapping from '../../src/db/redis/id-mapping.js';
import Helpers from './helpers.js'
import HooksPostCatcher from './hooks-post-catcher.js';

const MODULES = config.get('modules');
const WH_CONFIG = MODULES['../out/webhooks/index.js']?.config;
const CHECKSUM_ALGORITHM = 'sha1';
const WEBHOOKS_SUITE = process.env.WEBHOOKS_SUITE ? process.env.WEBHOOKS_SUITE === 'true' : false;
const ALL_TESTS = process.env.ALL_TESTS ? process.env.ALL_TESTS === 'true' : true;

export default function suite({
  application,
  redisClient,
  sharedSecret,
  testChannel,
  force,
}) {
  if (!WEBHOOKS_SUITE && !force) return;

  before((done) => {
    done();
  });

  beforeEach((done) => {
    const hooks = Hook.get().getAllGlobalHooks();

    hooks.forEach((hook) => {
      Helpers.flushredis(hook);
    });

    done();
  })

  after((done) => {
    const hooks = Hook.get().getAllGlobalHooks();

    hooks.forEach((hook) => {
      Helpers.flushredis(hook);
    });

    done();
  });

  describe('GET /hooks/list permanent', () => {
    it('should list permanent hook', (done) => {
      let getUrl = Utils.checksumAPI(
        Helpers.url + Helpers.listUrl,
        sharedSecret, CHECKSUM_ALGORITHM
      );
      getUrl = Helpers.listUrl + '?checksum=' + getUrl

      request(Helpers.url)
        .get(getUrl)
        .expect('Content-Type', /text\/xml/)
        .expect(200, () => {
          const hooks = Hook.get().getAllGlobalHooks();
          if (hooks && hooks.some(hook => hook.payload.permanent)) {
            done();
          } else {
            done(new Error ("permanent hook was not created"));
          }
        })
    })
  });

  describe('GET /hooks/destroy', () => {
    before((done) => {
      Hook.get().addSubscription({
        callbackURL: Helpers.callback,
        permanent: false,
        getRaw: false,
      }).then(() => { done(); }).catch(done);
    });

    it('should destroy a hook', (done) => {
      const hooks = Hook.get().getAllGlobalHooks();
      const hook = hooks[hooks.length-1].id;
      let getUrl = Utils.checksumAPI(
        Helpers.url + Helpers.destroyUrl(hook),
        sharedSecret,
        CHECKSUM_ALGORITHM,
      );
      getUrl = Helpers.destroyUrl(hook) + '&checksum=' + getUrl

      request(Helpers.url)
        .get(getUrl)
        .expect('Content-Type', /text\/xml/)
        .expect(200, () => {
          const hooks = Hook.get().getAllGlobalHooks();
          if (hooks && hooks.every(hook => hook.payload.callbackURL != Helpers.callback)) {
            done();
          } else {
            done(new Error("hook was not destroyed"));
          }
        })
    })
  });

  describe('GET /hooks/destroy permanent hook', () => {
    it('should not destroy the permanent hook', (done) => {
      let getUrl = Utils.checksumAPI(
        Helpers.url + Helpers.destroyPermanent,
        sharedSecret,
        CHECKSUM_ALGORITHM,
      ); getUrl = Helpers.destroyPermanent + '&checksum=' + getUrl
      request(Helpers.url)
        .get(getUrl)
        .expect('Content-Type', /text\/xml/)
        .expect(200, () => {
          const hooks = Hook.get().getAllGlobalHooks();
          if (hooks && hooks.some(hook => hook.payload.callbackURL == WH_CONFIG.permanentURLs[0].url)) {
            done();
          } else {
            done(new Error("should not delete permanent"));
          }
        })
    })
  });

  describe('GET /hooks/create getRaw hook', () => {
    after((done) => {
      const hooks = Hook.get().getAllGlobalHooks();
      Hook.get().removeSubscription(hooks[hooks.length-1].id)
        .then(() => { done(); })
        .catch(done);
    });

    it('should create a hook with getRaw=true', (done) => {
      let getUrl = Utils.checksumAPI(
        Helpers.url + Helpers.createUrl + Helpers.createRaw,
        sharedSecret,
        CHECKSUM_ALGORITHM,
      );
      getUrl = Helpers.createUrl + '&checksum=' + getUrl + Helpers.createRaw

      request(Helpers.url)
        .get(getUrl)
        .expect('Content-Type', /text\/xml/)
        .expect(200, () => {
          const hooks = Hook.get().getAllGlobalHooks();
          if (hooks && hooks.some((hook) => { return hook.payload.getRaw })) {
            done();
          } else {
            done(new Error("getRaw hook was not created"))
          }
        })
    })
  });

  describe('GET /hooks/create with a malformed getRaw', () => {
    const cbUrl = 'http://127.0.0.1:3014/callback';

    it('should answer createHookError and register nothing', (done) => {
      const createPath = `${Helpers.port}${Helpers.apiPath}create/?callbackURL=${HooksPostCatcher.encodeForUrl(cbUrl)}&getRaw=notabool`;
      const checksum = Utils.checksumAPI(Helpers.url + createPath, sharedSecret, CHECKSUM_ALGORITHM);

      request(Helpers.url)
        .get(`${createPath}&checksum=${checksum}`)
        .expect('Content-Type', /text\/xml/)
        .expect(200, (err, res) => {
          if (err) return done(err);
          if (!res.text.includes(responses.MESSAGE_KEYS.createHookError)) {
            return done(new Error(`expected createHookError, got: ${res.text}`));
          }
          if (Hook.get().findByField('callbackURL', cbUrl)) {
            return done(new Error("hook was registered despite the malformed getRaw"));
          }
          return done();
        })
    })
  });

  describe('unhandled errors in API handlers', () => {
    afterEach(() => {
      sinon.restore();
    });

    it('should answer XML instead of the default HTML error page', (done) => {
      // ipFromRequest runs in the request logging middleware, ahead of every
      // route, so throwing there reaches the router's terminal error handler.
      sinon.stub(Utils, 'ipFromRequest').throws(new Error('boom'));

      request(Helpers.url)
        .get(`${Helpers.port}${Helpers.apiPath}ping`)
        .expect('Content-Type', /text\/xml/)
        .expect(500, (err, res) => {
          if (err) return done(err);
          if (!res.text.includes(responses.MESSAGE_KEYS.unknownError)) {
            return done(new Error(`expected unknownError, got: ${res.text}`));
          }
          return done();
        })
    })
  });

  describe('GET /hooks/create without checksum', () => {
    it('should return 200 response with checksumError key', (done) => {
      request(Helpers.url)
        .get(Helpers.createUrl)
        .expect('Content-Type', /text\/xml/)
        .expect(200, (err, res) => {
          if (res.text.includes('checksumError')) {
            done();
          } else {
            done(new Error("Incorrect checksumError response: " + res.text));
          }
        })
    })
  });

  describe('/POST mapped message', () => {
    let catcher;

    before((done) => {
      catcher = new HooksPostCatcher(WH_CONFIG.permanentURLs[1].url);
      const hooks = Hook.get().getAllGlobalHooks();
      const hook = hooks[0];
      Helpers.flushredis(hook);
      catcher.start().then(() => {
        done();
      });
    });

    after((done) => {
      const hooks = Hook.get().getAllGlobalHooks();
      const hook = hooks[0];
      Helpers.flushredis(hook);
      catcher.stop();
      done();
    })

    it('should post mapped message ', (done) => {
      catcher.once('callback', (body) => {
        try {
          let parsed = JSON.parse(body?.event);
          if (parsed[0].data?.id) {
            done();
          } else {
            done(new Error("unmapped message"));
          }
        } catch (error) {
          done(error);
        }
      });

      redisClient.publish(testChannel, JSON.stringify(Helpers.rawMessage));
    })
  });

  describe('/POST mapped rap-post-events-ended message', () => {
    let catcher;

    before((done) => {
      catcher = new HooksPostCatcher(WH_CONFIG.permanentURLs[1].url);
      const hooks = Hook.get().getAllGlobalHooks();
      const hook = hooks[0];
      Helpers.flushredis(hook);
      catcher.start().then(() => {
        done();
      });
    });

    after((done) => {
      const hooks = Hook.get().getAllGlobalHooks();
      const hook = hooks[0];
      Helpers.flushredis(hook);
      catcher.stop();
      done();
    })

    it('should post mapped rap-post-events-ended message', (done) => {
      catcher.once('callback', (body) => {
        try {
          const parsed = JSON.parse(body?.event);
          const { id, attributes } = parsed[0].data || {};
          if (id === 'rap-post-events-ended'
            && attributes['record-id'] === Helpers.rawMessagePostEventsEnded.payload.record_id
            && attributes.success === true
            && attributes.workflow === 'post_events_mconf_data'
            && attributes.data?.activities?.length > 0) {
            done();
          } else {
            done(new Error("incorrectly mapped rap-post-events-ended message: " + body?.event));
          }
        } catch (error) {
          done(error);
        }
      });

      redisClient.publish(testChannel, JSON.stringify(Helpers.rawMessagePostEventsEnded));
    })
  });

  describe('/POST mapped user-role-changed message', () => {
    let catcher;

    before((done) => {
      catcher = new HooksPostCatcher(WH_CONFIG.permanentURLs[1].url);
      const hooks = Hook.get().getAllGlobalHooks();
      const hook = hooks[0];
      Helpers.flushredis(hook);
      catcher.start().then(() => {
        done();
      });
    });

    // Flushing Redis leaves the in-memory user mapping cache intact
    afterEach(() => {
      const { changedBy } = Helpers.rawMessageUserRoleChanged.core.body;
      return UserMapping.get().removeMapping(changedBy);
    });

    after((done) => {
      const hooks = Hook.get().getAllGlobalHooks();
      const hook = hooks[0];
      Helpers.flushredis(hook);
      catcher.stop();
      done();
    })

    it('should report the affected user and update its stored role', (done) => {
      const { body: roleChange } = Helpers.rawMessageUserRoleChanged.core;
      const onCallback = (body) => {
        try {
          const parsed = JSON.parse(body?.event);
          const { id, attributes } = parsed[0].data || {};
          // user-joined is only delivered after its user mapping is stored
          if (id === 'user-joined') {
            redisClient.publish(testChannel, JSON.stringify(Helpers.rawMessageUserRoleChanged));
            return;
          }

          catcher.removeListener('callback', onCallback);
          const storedUser = UserMapping.get().getUser(roleChange.userId);
          if (id === 'user-role-changed'
            && attributes.user['internal-user-id'] === roleChange.userId
            && attributes.user.role === roleChange.role
            && attributes.user['changed-by']?.['internal-user-id'] === roleChange.changedBy
            && attributes.user['changed-by']?.['external-user-id'] === ''
            && storedUser?.role === roleChange.role) {
            done();
          } else {
            done(new Error("incorrectly mapped user-role-changed message: " + body?.event));
          }
        } catch (error) {
          done(error);
        }
      };

      catcher.on('callback', onCallback);
      redisClient.publish(testChannel, JSON.stringify(Helpers.rawMessageUserJoined));
    })

    it('should resolve the external ID of the user who changed the role', (done) => {
      const { body: roleChange } = Helpers.rawMessageUserRoleChanged.core;
      // extId differs from intId, so echoing the internal ID fails the test
      const changerExtId = 'ext-moderator-0001';
      const changerJoined = JSON.parse(JSON.stringify(Helpers.rawMessageUserJoined));
      changerJoined.envelope.routing.userId = roleChange.changedBy;
      changerJoined.core.header.userId = roleChange.changedBy;
      changerJoined.core.body.intId = roleChange.changedBy;
      changerJoined.core.body.extId = changerExtId;

      const onCallback = (body) => {
        try {
          const { id, attributes } = JSON.parse(body?.event)[0].data || {};
          if (id === 'user-joined') {
            const next = attributes.user['internal-user-id'] === roleChange.changedBy
              ? Helpers.rawMessageUserJoined
              : Helpers.rawMessageUserRoleChanged;
            redisClient.publish(testChannel, JSON.stringify(next));
            return;
          }

          catcher.removeListener('callback', onCallback);
          const changedBy = attributes?.user?.['changed-by'];
          if (id === 'user-role-changed'
            && changedBy?.['internal-user-id'] === roleChange.changedBy
            && changedBy?.['external-user-id'] === changerExtId) {
            done();
          } else {
            done(new Error("changed-by not resolved: " + body?.event));
          }
        } catch (error) {
          done(error);
        }
      };

      catcher.on('callback', onCallback);
      redisClient.publish(testChannel, JSON.stringify(changerJoined));
    })
  });

  describe('/POST mapped meeting-room-configured message', () => {
    let catcher;
    const roomConfigured = Helpers.rawMessageRoomConfigured;
    const meetingIntId = roomConfigured.core.header.meetingId;
    const { setBy } = roomConfigured.core.body;

    // A copy of the room configured message with another mode and settings
    const withMode = (roomMode, settingsPatch = {}) => {
      const message = JSON.parse(JSON.stringify(roomConfigured));
      const { settings } = message.core.body;
      message.core.body.roomMode = roomMode;
      Object.keys(settingsPatch).forEach((group) => {
        settings[group] = { ...settings[group], ...settingsPatch[group] };
      });
      return message;
    };

    const mappedEventsOf = (body) => JSON.parse(body?.event).map((event) => event.data || {});

    before((done) => {
      catcher = new HooksPostCatcher(WH_CONFIG.permanentURLs[1].url);
      const hooks = Hook.get().getAllGlobalHooks();
      const hook = hooks[0];
      Helpers.flushredis(hook);
      catcher.start().then(() => {
        done();
      });
    });

    // Flushing Redis leaves the in-memory mapping caches intact. A test that
    // times out leaves its listener behind, so drop it here.
    afterEach(() => {
      catcher.removeAllListeners('callback');
      return Promise.all([
        UserMapping.get().removeMapping(setBy),
        IDMapping.get().removeMapping(meetingIntId),
      ]);
    });

    after((done) => {
      const hooks = Hook.get().getAllGlobalHooks();
      const hook = hooks[0];
      Helpers.flushredis(hook);
      catcher.stop();
      done();
    })

    it('should report the applied mode and its settings in a single event', (done) => {
      const { body: applied } = roomConfigured.core;
      let reports = 0;

      const onCallback = (body) => {
        try {
          mappedEventsOf(body).forEach(({ id, attributes }) => {
            if (id === 'meeting-room-configured') {
              reports += 1;
              const roomMode = attributes['room-mode'];
              if (attributes.meeting['internal-meeting-id'] !== meetingIntId
                || roomMode?.mode !== applied.roomMode
                || JSON.stringify(roomMode?.settings) !== JSON.stringify(applied.settings)
                || roomMode?.['set-on'] !== applied.setOn
                || roomMode?.['set-by']?.['internal-user-id'] !== setBy
                || roomMode?.['set-by']?.['external-user-id'] !== '') {
                throw new Error("incorrectly mapped meeting-room-configured message: " + body?.event);
              }
              // A second report of this apply would be dispatched along with
              // the first one, ahead of this marker
              redisClient.publish(testChannel, JSON.stringify(Helpers.rawMessage));
              return;
            }

            if (id === 'user-presenter-assigned') {
              catcher.removeListener('callback', onCallback);
              if (reports === 1) {
                done();
              } else {
                done(new Error(`expected one meeting-room-configured event, got ${reports}`));
              }
            }
          });
        } catch (error) {
          catcher.removeListener('callback', onCallback);
          done(error);
        }
      };

      catcher.on('callback', onCallback);
      redisClient.publish(testChannel, JSON.stringify(roomConfigured));
    })

    it('should report it again when the mode changes or is applied again after an edit', (done) => {
      // class -> meeting -> meeting again, after an edit to its settings
      const meeting = {
        lockSettings: { presenterPolicy: 'freeForAll' },
        usersPolicies: { multiUserWhiteboardEnabled: false },
      };
      const applied = [
        roomConfigured,
        withMode('meeting', meeting),
        withMode('meeting', { ...meeting, lockSettings: { ...meeting.lockSettings, disablePublicChat: true } }),
      ];
      const reported = [];

      const onCallback = (body) => {
        try {
          mappedEventsOf(body).forEach(({ id, attributes }) => {
            if (id !== 'meeting-room-configured') return;
            reported.push(attributes['room-mode']);

            if (reported.length < applied.length) {
              redisClient.publish(testChannel, JSON.stringify(applied[reported.length]));
              return;
            }

            catcher.removeListener('callback', onCallback);
            const matches = applied.every(({ core: { body: sent } }, index) => (
              reported[index]?.mode === sent.roomMode
              && JSON.stringify(reported[index]?.settings) === JSON.stringify(sent.settings)
            ));
            if (matches) {
              done();
            } else {
              done(new Error("room modes not reported in full: " + JSON.stringify(reported)));
            }
          });
        } catch (error) {
          catcher.removeListener('callback', onCallback);
          done(error);
        }
      };

      catcher.on('callback', onCallback);
      redisClient.publish(testChannel, JSON.stringify(applied[0]));
    })

    it('should resolve the external ID of the user who applied the mode', (done) => {
      // extId differs from intId, so echoing the internal ID fails the test
      const setterExtId = 'ext-moderator-0001';
      const setterJoined = JSON.parse(JSON.stringify(Helpers.rawMessageUserJoined));
      setterJoined.envelope.routing.meetingId = meetingIntId;
      setterJoined.envelope.routing.userId = setBy;
      setterJoined.core.header.meetingId = meetingIntId;
      setterJoined.core.header.userId = setBy;
      setterJoined.core.body.intId = setBy;
      setterJoined.core.body.extId = setterExtId;

      const onCallback = (body) => {
        try {
          mappedEventsOf(body).forEach(({ id, attributes }) => {
            // user-joined is only delivered after its user mapping is stored
            if (id === 'user-joined' && attributes.user['internal-user-id'] === setBy) {
              redisClient.publish(testChannel, JSON.stringify(roomConfigured));
              return;
            }
            if (id !== 'meeting-room-configured') return;

            catcher.removeListener('callback', onCallback);
            const setByUser = attributes['room-mode']?.['set-by'];
            if (setByUser?.['internal-user-id'] === setBy
              && setByUser?.['external-user-id'] === setterExtId) {
              done();
            } else {
              done(new Error("set-by not resolved: " + body?.event));
            }
          });
        } catch (error) {
          catcher.removeListener('callback', onCallback);
          done(error);
        }
      };

      catcher.on('callback', onCallback);
      redisClient.publish(testChannel, JSON.stringify(setterJoined));
    })

    // akka sends it in every meeting; nothing here may gate it on those flags
    it('should report it in a meeting created without record and meetingKeepEvents', (done) => {
      const meetingExtId = 'room-configured-no-record';
      const created = JSON.parse(JSON.stringify(Helpers.rawMessageMeetingCreated));
      created.core.body.props.meetingProp.intId = meetingIntId;
      created.core.body.props.meetingProp.extId = meetingExtId;
      created.core.body.props.recordProp.record = false;
      created.core.body.props.recordProp.keepEvents = false;

      const onCallback = (body) => {
        try {
          mappedEventsOf(body).forEach(({ id, attributes }) => {
            // meeting-created is only delivered after its meeting mapping is stored
            if (id === 'meeting-created' && attributes.meeting['internal-meeting-id'] === meetingIntId) {
              redisClient.publish(testChannel, JSON.stringify(roomConfigured));
              return;
            }
            if (id !== 'meeting-room-configured') return;

            catcher.removeListener('callback', onCallback);
            if (attributes.meeting['internal-meeting-id'] === meetingIntId
              && attributes.meeting['external-meeting-id'] === meetingExtId
              && attributes['room-mode']?.mode === roomConfigured.core.body.roomMode) {
              done();
            } else {
              done(new Error("meeting-room-configured not delivered: " + body?.event));
            }
          });
        } catch (error) {
          catcher.removeListener('callback', onCallback);
          done(error);
        }
      };

      catcher.on('callback', onCallback);
      redisClient.publish(testChannel, JSON.stringify(created));
    })

    it('should forward roomConfig intact alongside the other settings', (done) => {
      const { settings: sent } = roomConfigured.core.body;

      const onCallback = (body) => {
        try {
          mappedEventsOf(body).forEach(({ id, attributes }) => {
            if (id !== 'meeting-room-configured') return;

            catcher.removeListener('callback', onCallback);
            const settings = attributes['room-mode']?.settings || {};
            const { roomConfig } = settings;
            // every flag is forwarded, the false ones included
            const flags = Object.keys(sent.roomConfig);
            const intact = roomConfig
              && Object.keys(roomConfig).length === flags.length
              && flags.every((flag) => roomConfig[flag] === sent.roomConfig[flag]);
            const others = ['lockSettings', 'usersPolicies', 'voiceSettings'].every((group) => (
              JSON.stringify(settings[group]) === JSON.stringify(sent[group])
            ));
            if (intact && others) {
              done();
            } else {
              done(new Error("roomConfig not forwarded intact: " + body?.event));
            }
          });
        } catch (error) {
          catcher.removeListener('callback', onCallback);
          done(error);
        }
      };

      catcher.on('callback', onCallback);
      redisClient.publish(testChannel, JSON.stringify(roomConfigured));
    })

    // servers without roomConfig in RoomConfiguredEvtMsg
    it('should report it without roomConfig when the server does not send it', (done) => {
      const legacy = JSON.parse(JSON.stringify(roomConfigured));
      delete legacy.core.body.settings.roomConfig;

      const onCallback = (body) => {
        try {
          mappedEventsOf(body).forEach(({ id, attributes }) => {
            if (id !== 'meeting-room-configured') return;

            catcher.removeListener('callback', onCallback);
            const roomMode = attributes['room-mode'];
            const groups = Object.keys(roomMode?.settings || {});
            if (roomMode?.mode === legacy.core.body.roomMode
              && !groups.includes('roomConfig')
              && JSON.stringify(roomMode.settings) === JSON.stringify(legacy.core.body.settings)) {
              done();
            } else {
              done(new Error("legacy meeting-room-configured incorrectly mapped: " + body?.event));
            }
          });
        } catch (error) {
          catcher.removeListener('callback', onCallback);
          done(error);
        }
      };

      catcher.on('callback', onCallback);
      redisClient.publish(testChannel, JSON.stringify(legacy));
    })
  });

  describe('/POST raw message', () => {
    let catcher;

    before((done) => {
      catcher = new HooksPostCatcher(WH_CONFIG.permanentURLs[0].url);
      const hooks = Hook.get().getAllGlobalHooks();
      const hook = hooks[0];
      Helpers.flushredis(hook);
      catcher.start().then(() => {
        done();
      });
    });

    after((done) => {
      catcher.stop();
      const hooks = Hook.get().getAllGlobalHooks();
      Hook.get().removeSubscription(hooks[hooks.length-1].id)
        .then(() => { done(); })
        .catch(done);
      Helpers.flushredis(hooks[hooks.length-1]);
    });

    it('should post raw message ', (done) => {
      // The raw hook gets every event the suite publishes, and deliveries made
      // while nothing listened here are retried, Helpers.rawMessage included:
      // this one is tagged with its own timestamp, and the others are skipped
      const message = JSON.parse(JSON.stringify(Helpers.rawMessage));
      message.envelope.timestamp = Date.now();

      const onCallback = (body) => {
        try {
          const [event] = JSON.parse(body?.event);
          // A mapped event has data; raw ones come as their source sent them
          if (event?.data != null) {
            catcher.removeListener('callback', onCallback);
            done(new Error("message is not raw: " + body?.event));
            return;
          }
          if (event?.envelope?.name !== message.envelope.name
            || event.envelope.timestamp !== message.envelope.timestamp) return;
          catcher.removeListener('callback', onCallback);
          done();
        } catch (error) {
          catcher.removeListener('callback', onCallback);
          done(error);
        }
      };

      catcher.on('callback', onCallback);
      redisClient.publish(testChannel, JSON.stringify(message));
    })
  });

  describe('GET /hooks/create with meetingID', () => {
    const meetingId = 'test-create-with-meetingID';
    const cbUrl = 'http://127.0.0.1:3012/callback';

    after((done) => {
      const callbackHook = Hook.get().findByField('callbackURL', cbUrl);

      if (callbackHook) {
        Hook.get().removeSubscription(callbackHook.id)
          .then(() => { done(); })
          .catch(done);
      } else {
        done();
      }
    });

    it('should register hook with meetingID and list it with meetingID', (done) => {
      const encodedCb = HooksPostCatcher.encodeForUrl(cbUrl);
      const createPath = `${Helpers.port}${Helpers.apiPath}create/?callbackURL=${encodedCb}&meetingID=${encodeURIComponent(meetingId)}`;
      const checksum = Utils.checksumAPI(Helpers.url + createPath, sharedSecret, CHECKSUM_ALGORITHM);
      const createUrl = `${createPath}&checksum=${checksum}`;

      request(Helpers.url)
        .get(createUrl)
        .expect('Content-Type', /text\/xml/)
        .expect(200)
        .then(() => {
          // List by meetingID and expect a hook with the provided meetingID tag
          const listPath = `${Helpers.port}${Helpers.apiPath}list/?meetingID=${encodeURIComponent(meetingId)}`;
          const listChecksum = Utils.checksumAPI(Helpers.url + listPath, sharedSecret, CHECKSUM_ALGORITHM);
          const listUrl = `${listPath}&checksum=${listChecksum}`;

          return request(Helpers.url)
            .get(listUrl)
            .expect('Content-Type', /text\/xml/)
            .expect(200)
            .then((res) => {
              const body = res.text || '';
              if (!body.includes(`<meetingID><![CDATA[${meetingId}]]></meetingID>`)) {
                throw new Error(`meetingID tag missing in list response. Body: ${body}`);
              }
              if (!body.includes(`<![CDATA[${cbUrl}]]>`)) {
                throw new Error(`callbackURL missing in list response. Body: ${body}`);
              }
            });
        })
        .then(() => done())
        .catch(done);
    });
  });

  describe('delivery to meeting-scoped hooks', () => {
    let scopedHookId, globalHookId;
    let scopedCatcher, globalCatcher;
    const meetingExtId = Helpers.rawMessageMeetingCreated.core.body.props.meetingProp.extId;
    const meetingIntId = Helpers.rawMessageMeetingCreated.core.body.props.meetingProp.intId;
    const globalExtId = 'delivery-to-meeting-scoped-hooks-other-external-id';
    const globalIntId = 'delivery-to-meeting-scoped-hooks-other-internal-id';
    const scopedCallbackUrl = 'http://127.0.0.1:3011/callback';
    const globalCallbackUrl = 'http://127.0.0.1:3013/callback';

    // Events to be used: scoped meeting-created and user-joined, and global meeting-created
    const scopedJoinEvent = JSON.parse(JSON.stringify(Helpers.rawMessageUserJoined));
    scopedJoinEvent.envelope.routing.meetingId = meetingIntId;
    const scopedEvents = [Helpers.rawMessageMeetingCreated,
      scopedJoinEvent,
    ];
    const globalEvent = JSON.parse(JSON.stringify(Helpers.rawMessageMeetingCreated));
    globalEvent.core.body.props.meetingProp.extId = globalExtId;
    globalEvent.core.body.props.meetingProp.intId = globalIntId;
    const globalEvents = [globalEvent];

    before(async () => {
      const staleScoped = Hook.get().findByField('callbackURL', scopedCallbackUrl);
      if (staleScoped?.id) await Hook.get().removeSubscription(staleScoped.id);
      const staleGlobal = Hook.get().findByField('callbackURL', globalCallbackUrl);
      if (staleGlobal?.id) await Hook.get().removeSubscription(staleGlobal.id);

      scopedCatcher = await Helpers.createHooksCatcher(scopedCallbackUrl);
      globalCatcher = await Helpers.createHooksCatcher(globalCallbackUrl);

      // Register global hook to account for global events
      const globalCbUrl = HooksPostCatcher.encodeForUrl(globalCallbackUrl);
      const globalCreatePath = `${Helpers.port}${Helpers.apiPath}create/?callbackURL=${globalCbUrl}`;
      const globalCreateChecksum = Utils.checksumAPI(Helpers.url + globalCreatePath, sharedSecret, CHECKSUM_ALGORITHM);
      const globalCreateUrl = `${globalCreatePath}&checksum=${globalCreateChecksum}`;
      await request(Helpers.url).get(globalCreateUrl).expect(200);

      // Register scoped hook to meetingExtId
      const scopedCbUrl = HooksPostCatcher.encodeForUrl(scopedCallbackUrl);
      const scopedCreatePath = `${Helpers.port}${Helpers.apiPath}create/?callbackURL=${scopedCbUrl}&meetingID=${encodeURIComponent(meetingExtId)}`;
      const scopedCreateChecksum = Utils.checksumAPI(Helpers.url + scopedCreatePath, sharedSecret, CHECKSUM_ALGORITHM);
      const scopedCreateUrl = `${scopedCreatePath}&checksum=${scopedCreateChecksum}`;
      await request(Helpers.url).get(scopedCreateUrl).expect(200);

      scopedHookId = Hook.get().findByField('callbackURL', scopedCallbackUrl)?.id || null;
      globalHookId = Hook.get().findByField('callbackURL', globalCallbackUrl)?.id || null;
    });

    after((done) => {
      Helpers.stopHooksCatcher(scopedCatcher);
      Helpers.stopHooksCatcher(globalCatcher);
      const removals = [];

      if (scopedHookId) removals.push(Hook.get().removeSubscription(scopedHookId));
      if (globalHookId) removals.push(Hook.get().removeSubscription(globalHookId));
      if (removals.length > 0) {
        Promise.allSettled(removals).then(() => done()).catch(done);
      } else {
        done();
      }
    });

    it('should only receive events for its meeting', (done) => {
      let seenScopedEvents = 0;
      let seenGlobalEvents = 0;
      let finished = false;

      const maybeFinish = () => {
        if (!finished
          && seenScopedEvents == scopedEvents.length
          && seenGlobalEvents == (globalEvents.length + scopedEvents.length)) {
          finished = true;
          scopedCatcher.removeAllListeners('callback');
          globalCatcher.removeAllListeners('callback');
          done();
        }
      };

      const onScoped = ({ event }) => {
        try {
          const parsed = JSON.parse(event);
          const extId = parsed[0]?.data?.attributes?.meeting?.['external-meeting-id'];
          const eventName = parsed[0]?.data?.id;

          if (extId === meetingExtId) seenScopedEvents++;

          // If a global meeting leaks, throw
          if (extId && extId !== meetingExtId) {
            finished = true;
            done(new Error(`scoped hook received global meeting '${extId}'`));
          } else {
            if (eventName === "meeting-created") {
              // Send a scoped user joined event to the scoped meeting
              redisClient.publish(testChannel, JSON.stringify(scopedEvents[1]));
            }
            maybeFinish();
          }
        } catch (e) {
          finished = true;
          done(e);
        }
      };

      const onGlobal = ({ event }) => {
        try {
          const parsed = JSON.parse(event);
          const extId = parsed[0]?.data?.attributes?.meeting?.['external-meeting-id'];
          const intId = parsed[0]?.data?.attributes?.meeting?.['internal-meeting-id'];

          // Global hooks should receive all events
          if (((extId === globalExtId) && (intId === globalIntId))
            || ((extId === meetingExtId) && (intId === meetingIntId))) {
            seenGlobalEvents++;
          }

          maybeFinish();
        } catch (e) {
          finished = true;
          done(e);
        }
      };

      scopedCatcher.on('callback', onScoped);
      globalCatcher.on('callback', onGlobal);

      // Seed event for target meeting
      redisClient.publish(testChannel, JSON.stringify(scopedEvents[0]));
      // Send a global event for a different meeting - override extId and intId manually
      redisClient.publish(testChannel, JSON.stringify(globalEvents[0]));
    });
  });

  describe('checksum uniqueness', () => {
    let catcher;
    let hookId = null;
    let originalAuthMode = null;
    let outWebhooksImpl = null;

    before((done) => {
      Helpers.createHooksCatcher('http://127.0.0.1:3009/callback')
        .then((c) => {
          catcher = c;
          // Force auth mode to checksum for this test
          const outModules = application.moduleManager.getOutputModules();
          const whWrapper = outModules.find((m) => m.name.includes(Object.keys(MOD_CONFIG)[0]));
          outWebhooksImpl = whWrapper && whWrapper._module;
          originalAuthMode = outWebhooksImpl?.webhooks?.config?.server?.auth2_0;

          if (outWebhooksImpl?.webhooks?.config?.server) {
            outWebhooksImpl.webhooks.config.server.auth2_0 = false;
          }

          return Hook.get().addSubscription({
            callbackURL: 'http://127.0.0.1:3009/callback',
            permanent: false,
            getRaw: false,
          });
        })
        .then(({ id, hook }) => {
          hookId = id || (hook && hook.id) || null;
          done();
        })
        .catch(done);
    });

    after((done) => {
      Helpers.stopHooksCatcher(catcher);
      try {
        // Restore original auth mode
        if (outWebhooksImpl?.webhooks?.config?.server && originalAuthMode !== null) {
          outWebhooksImpl.webhooks.config.server.auth2_0 = originalAuthMode;
        }
      } catch (e) {
        done(e);
      }

      if (hookId != null) {
        Hook.get().removeSubscription(hookId)
          .then(() => { done(); })
          .catch(done);
      } else {
        done();
      }
    });

    it('should vary checksum per different events', (done) => {
      const checksums = [];

      const collectChecksums = ({ url = '' }) => {
        try {
          const qIndex = url.indexOf('?');
          const query = qIndex >= 0 ? url.substring(qIndex + 1) : '';
          const params = new URLSearchParams(query);
          const checksum = params.get('checksum');

          if (checksum) checksums.push(checksum);

          if (checksums.length === 2) {
            if (checksums[0] !== checksums[1]) {
              done();
            } else {
              done(new Error(`checksum should differ across events, but was the same: ${checksums[0]}`));
            }
          }
        } catch (error) {
          done(error);
        }
      };

      catcher.on('callback:request', collectChecksums);

      redisClient.publish(testChannel, JSON.stringify(Helpers.rawMessage));
      redisClient.publish(testChannel, JSON.stringify(Helpers.rawMessageUserJoined));
    });
  });
}

export const MOD_CONFIG = {
  '../out/webhooks/index.js': {
    enabled: WEBHOOKS_SUITE || ALL_TESTS,
    config: {
      queueSize: 10,
      permanentURLs: [
        { url: Helpers.rawCatcherURL, getRaw: true },
        { url: Helpers.mappedCatcherURL, getRaw: false },
      ],
    },
  },
};
