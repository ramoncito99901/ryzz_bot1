import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DiscordService } from './discord.service';
import { WelcomeService } from './services/welcome.service';
import { BirthdayService } from './services/birthday.service';
import { VerificationService } from './services/verification.service';
import { RoleService } from './services/role.service';
import { StreamingService } from './services/streaming.service';
import { TempChannelService } from './services/temp-channel.service';
import { MessageLogService } from './services/message-log.service';
import { AnnouncementService } from './services/announcement.service';
import { GameRolesService } from './services/game-roles.service';
import { MusicService } from './services/music.service';
import { AIChatService } from './services/ai-chat.service';
import { WarningService } from './services/warning.service';
import { GiveawayService } from './services/giveaway.service';
import { SuggestionService } from './services/suggestion.service';
import { PrismaService } from '../prisma.service';
import { BirthdayController } from './birthday.controller';

@Module({
  imports: [ConfigModule],
  controllers: [BirthdayController],
  providers: [
    PrismaService,
    DiscordService,
    WelcomeService,
    BirthdayService,
    VerificationService,
    RoleService,
    StreamingService,
    TempChannelService,
    MessageLogService,
    AnnouncementService,
    GameRolesService,
    MusicService,
    AIChatService,
    WarningService,
    GiveawayService,
    SuggestionService,
  ],
  exports: [DiscordService],
})
export class DiscordModule {}
