import { REST } from '@discordjs/rest';
import { Routes } from 'discord-api-types/v10';
import * as dotenv from 'dotenv';
import * as path from 'path';

// Load environment variables
dotenv.config({ path: path.join(__dirname, '../.env') });

const commands = [
  {
    name: 'verificar',
    description: '[ADMIN] Envía el mensaje de verificación con botón',
  },
  {
    name: 'roles',
    description: 'Abre el menú de selección de roles personales',
  },
  {
    name: 'cumpleaños',
    description: 'Registra o actualiza tu fecha de cumpleaños',
    options: [
      {
        name: 'fecha',
        type: 3, // STRING
        description: 'Tu fecha de cumpleaños (formato: DD/MM/AAAA)',
        required: true,
      },
    ],
  },
  {
    name: 'aviso',
    description: '[ADMIN] Envía un aviso/anuncio al servidor',
  },
  {
    name: 'setup-games',
    description: '[ADMIN] Configura el menú de selección de roles de juegos',
  },
  // 🎵 Music Commands
  {
    name: 'play',
    description: 'Reproduce música desde YouTube o Spotify',
    options: [
      {
        name: 'cancion',
        type: 3, // STRING
        description: 'URL de YouTube/Spotify o nombre de la canción',
        required: true,
      },
    ],
  },
  {
    name: 'skip',
    description: 'Salta la canción actual',
  },
  {
    name: 'stop',
    description: 'Detiene la música y limpia la cola',
  },
  {
    name: 'pause',
    description: 'Pausa la música actual',
  },
  {
    name: 'resume',
    description: 'Reanuda la música pausada',
  },
  {
    name: 'queue',
    description: 'Muestra la cola de reproducción actual',
  },
  {
    name: 'nowplaying',
    description: 'Muestra la canción que se está reproduciendo',
  },
  // ⚠️ Moderation Commands
  {
    name: 'warn',
    description: '[MOD] Dar una advertencia a un usuario',
    options: [
      {
        name: 'usuario',
        type: 6, // USER
        description: 'Usuario a advertir',
        required: true,
      },
      {
        name: 'razon',
        type: 3, // STRING
        description: 'Razón de la advertencia',
        required: true,
      },
    ],
  },
  {
    name: 'warnings',
    description: '[MOD] Ver advertencias de un usuario',
    options: [
      {
        name: 'usuario',
        type: 6, // USER
        description: 'Usuario a consultar',
        required: true,
      },
    ],
  },
  {
    name: 'unwarn',
    description: '[ADMIN] Quitar la última advertencia de un usuario',
    options: [
      {
        name: 'usuario',
        type: 6, // USER
        description: 'Usuario',
        required: true,
      },
    ],
  },
  // 🎁 Giveaway Commands
  {
    name: 'giveaway',
    description: '[ADMIN] Crear un sorteo',
    options: [
      {
        name: 'duracion',
        type: 3, // STRING
        description: 'Duración (ej: 30s, 5m, 1h, 2d)',
        required: true,
      },
      {
        name: 'premio',
        type: 3, // STRING
        description: 'Premio del sorteo',
        required: true,
      },
      {
        name: 'ganadores',
        type: 4, // INTEGER
        description: 'Número de ganadores (por defecto: 1)',
        required: false,
      },
    ],
  },
  // 💡 Suggestion Commands
  {
    name: 'sugerencia',
    description: 'Enviar una sugerencia',
    options: [
      {
        name: 'texto',
        type: 3, // STRING
        description: 'Tu sugerencia',
        required: true,
      },
    ],
  },
];

async function registerCommands() {
  const token = process.env.DISCORD_BOT_TOKEN;
  const clientId = process.env.DISCORD_CLIENT_ID;
  const guildId = process.env.DISCORD_GUILD_ID;

  if (!token) {
    console.error('❌ DISCORD_BOT_TOKEN no está configurado');
    process.exit(1);
  }

  if (!clientId) {
    console.error('❌ DISCORD_CLIENT_ID no está configurado');
    console.log('\n💡 Para obtener tu CLIENT_ID:');
    console.log('   1. Ve a https://discord.com/developers/applications');
    console.log('   2. Selecciona tu bot');
    console.log('   3. Copia el "Application ID" de la página General Information');
    process.exit(1);
  }

  const rest = new REST({ version: '10' }).setToken(token);

  try {
    console.log('🔄 Registrando comandos slash...');

    if (guildId) {
      // Register guild commands (instant, for testing)
      await rest.put(Routes.applicationGuildCommands(clientId, guildId), {
        body: commands,
      });
      console.log(`✅ Comandos registrados exitosamente en el servidor ${guildId}`);
    } else {
      // Register global commands (takes up to 1 hour)
      await rest.put(Routes.applicationCommands(clientId), {
        body: commands,
      });
      console.log('✅ Comandos globales registrados exitosamente (puede tomar hasta 1 hora en aplicarse)');
    }

    console.log('\n🎉 Comandos disponibles:');
    commands.forEach((cmd) => {
      console.log(`   /${cmd.name} - ${cmd.description}`);
    });
  } catch (error) {
    console.error('❌ Error al registrar comandos:', error);
    process.exit(1);
  }
}

registerCommands();
