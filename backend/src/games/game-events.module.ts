import { Global, Module } from '@nestjs/common';
import { GameEventsBus } from './game-events.bus.js';

/** Global : le studio publie aussi (parties fermées par le back-office). */
@Global()
@Module({
  providers: [GameEventsBus],
  exports: [GameEventsBus],
})
export class GameEventsModule {}
