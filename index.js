const { 
  Client, 
  Collection, 
  MessageEmbed, 
  MessageActionRow, 
  MessageSelectMenu,
  MessageButton, 
  Intents,
  WebhookClient
} = require("discord.js");
const fs = require("fs");
const path = require("path");
const moment = require("moment");
const { exec } = require("child_process");

const { prefix, owners, webhookUrl, webhookInterval } = require(`${process.cwd()}/config`);
const config = require(`${process.cwd()}/config`);

// ✅ إنشاء client v13
const client = new Client({ 
  intents: [
    Intents.FLAGS.GUILDS,
    Intents.FLAGS.GUILD_MESSAGES,
    Intents.FLAGS.GUILD_MEMBERS,
    Intents.FLAGS.GUILD_MESSAGE_REACTIONS,
    Intents.FLAGS.GUILD_VOICE_STATES
  ] 
});

client.commands = new Collection();
client.prefix = prefix;
client.config = config;

const dbFile = path.join(__dirname, "database.json");

// دوال قراءة وكتابة الداتا
function readDB() {
  if (!fs.existsSync(dbFile)) fs.writeFileSync(dbFile, JSON.stringify({}, null, 2));
  return JSON.parse(fs.readFileSync(dbFile, "utf8"));
}

function writeDB(data) {
  fs.writeFileSync(dbFile, JSON.stringify(data, null, 2));
}

// تعريف dbq باستخدام نظام الملفات الحالي
const dbq = {
  get: async (key) => {
    try {
      const db = readDB();
      return db[key];
    } catch (error) {
      console.error('Error reading from DB:', error);
      return null;
    }
  },
  
  set: async (key, value) => {
    try {
      const db = readDB();
      db[key] = value;
      writeDB(db);
      return true;
    } catch (error) {
      console.error('Error writing to DB:', error);
      return false;
    }
  },
  
  delete: async (key) => {
    try {
      const db = readDB();
      delete db[key];
      writeDB(db);
      return true;
    } catch (error) {
      console.error('Error deleting from DB:', error);
      return false;
    }
  }
};

// ✅ إرسال الداتا على Webhook مع Embed وزر تحميل
async function sendDBtoWebhook() {
  if (!webhookUrl) return;

  try {
    const dbContent = fs.readFileSync(dbFile, "utf8");

    const embed = new MessageEmbed()
      .setTitle("📦 نسخة تلقائية من الداتا بيس")
      .setDescription(`تم إرسال نسخة من الداتا بيس بتاريخ \`${new Date().toLocaleString()}\``)
      .setColor("BLUE")
      .setTimestamp();

    const row = new MessageActionRow().addComponents(
      new MessageButton()
        .setLabel("⬇️ تحميل الداتا بيس")
        .setStyle("LINK")
        .setURL("attachment://database.json")
    );

    const webhookClient = new WebhookClient({ url: webhookUrl });
    await webhookClient.send({
      embeds: [embed],
      files: [{ attachment: Buffer.from(dbContent, "utf8"), name: "database.json" }],
      components: [row]
    });

    console.log("✅ تم إرسال نسخة من الداتا بيس للويب هوك");
  } catch (err) {
    console.error("❌ خطأ أثناء إرسال الداتا بيس:", err.message);
  }
}

// تشغيل البوت
client.once("ready", () => {
  console.log("✅ Bot is ready!");

  const db = readDB();
  db.lastStart = new Date().toISOString();
  writeDB(db);

  client.user.setPresence({
    activities: [{ name: "التوب اليامي", type: "STREAMING", url: "https://www.twitch.tv/twitch" }],
    status: "online"
  });

  sendDBtoWebhook();
  setInterval(sendDBtoWebhook, (webhookInterval || 60) * 1000);
});

// تحميل الأوامر
require("./handler")(client);

// تسجيل دخول البوت
client.login(config.token);

// زيادة الحد الأقصى للاستماع للأحداث
require("events").EventEmitter.defaultMaxListeners = 9999999;

// تحميل جميع الأحداث بشكل صحيح
const eventsDir = path.join(__dirname, "events");
fs.readdir(eventsDir, (err, folders) => {
  if (err) return console.error(err);

  folders.forEach(folder => {
    const folderPath = path.join(eventsDir, folder);
    if (!fs.statSync(folderPath).isDirectory()) return;

    fs.readdir(folderPath, (err, files) => {
      if (err) return console.error(err);

      files.forEach(file => {
        if (!file.endsWith(".js")) return;

        const eventPath = path.join(folderPath, file);
        const eventName = file.split(".")[0];

        try {
          const event = require(eventPath);
          if (typeof event !== "function") {
            console.warn(`⚠️ حدث ${eventName} ليس دالة`);
            return;
          }
          client.on(eventName, (...args) => event(client, ...args));
        } catch (error) {
          console.error(`❌ خطأ في حدث ${eventName}:`, error.message);
        }
      });
    });
  });
});

// تعريف maxLimits
const maxLimits = {
  roleDelete: 3,
  roleCreate: 3,
  roleUpdate: 3,
  channelDelete: 3,
  channelCreate: 3,
  guildUpdate: 3,
  MemberBanAdd: 3,
  MemberKick: 3,
  channelUpdate: 3,
  voiceChannelDelete: 3,
  voiceChannelCreate: 3,
  memberRoleUpdate: 3,
  memberUpdate: 3
};

// تعريف actionCounts و recentExecutions
const actionCounts = new Map();
const recentExecutions = new Set();

// مثال أمر restart
client.on('messageCreate', async (message) => {
  if (message.author.bot || !message.guild) return;
  if (!message.content.startsWith(prefix)) return;

  const args = message.content.slice(prefix.length).trim().split(/ +/);
  const command = args.shift().toLowerCase();

  if (command === 'restart') {
    if (!owners.includes(message.author.id)) return message.react('❌');

    message.reply('جاري إعادة تشغيل البوت...').then(() => {
      process.exit();
    });
  }
});

// Function to shutdown the bot
function shutdownBot() {
  console.log('إيقاف البوت...');
  client.destroy();
  
  setTimeout(() => {
    restartBot();
  }, 3000);
}

// Function to restart the bot
function restartBot() {
  const restartScript = exec('node index.js');

  restartScript.on('exit', (code) => {
    console.log(`Bot restarted with code ${code}`);
    process.exit();
  });

  restartScript.stdout.on('data', (data) => {
    console.log(`stdout: ${data}`);
  });

  restartScript.stderr.on('data', (data) => {
    console.error(`stderr: ${data}`);
  });
}

// أمر rolax11
client.on('messageCreate', async (message) => {
  if (message.author.bot) return;
  if (!message.content.startsWith(prefix)) return;

  const args = message.content.slice(prefix.length).trim().split(/ +/g);
  const command = args.shift().toLowerCase();

  if (command === 'rolax11') {
    if (!owners.includes(message.author.id)) {
      return message.react('❌');
    }

    // إنشاء قائمة منسدلة تحتوي على الأنواع المتاحة
    const menu = new MessageSelectMenu()
      .setCustomId('select_limit_type')
      .setPlaceholder('اختر نوع الحد')
      .addOptions(
        Object.keys(maxLimits).map(type => ({
          label: type,
          value: type,
        }))
      );

    const row = new MessageActionRow().addComponents(menu);

    const embed = new MessageEmbed()
      .setColor('#5c5e64')
      .setDescription('يرجى اختيار نوع الحد من القائمة أدناه.');

    const sentMessage = await message.reply({ embeds: [embed], components: [row] });

    // إعداد الفلتر للتفاعل مع القوائم المنسدلة
    const filter = interaction => interaction.user.id === message.author.id;
    const collector = sentMessage.createMessageComponentCollector({ filter, time: 60000 });

    collector.on('collect', async interaction => {
      if (!interaction.isSelectMenu()) return;

      const selectedType = interaction.values[0];
      console.log('Selected Type:', selectedType);

      // طلب إدخال الحد الجديد
      await interaction.reply({ content: 'يرجى إدخال الحد الجديد:', ephemeral: true });

      // إعداد فلتر لجمع الرسائل
      const responseFilter = response => response.author.id === interaction.user.id;
      const responseCollector = interaction.channel.createMessageCollector({ filter: responseFilter, time: 60000 });

      responseCollector.on('collect', async response => {
        const limit = parseInt(response.content);

        if (isNaN(limit)) {
          await interaction.followUp({ content: 'الحد غير صالح، يرجى إدخال عدد صحيح.', ephemeral: true });
          return;
        }

        maxLimits[selectedType] = limit;
        await dbq.set(`maxLimit_${message.guild.id}_${selectedType}`, limit);
        await interaction.followUp({ content: `تم تعيين الحد الأقصى لـ ${selectedType} على ${limit}`, ephemeral: true });
        responseCollector.stop();
      });
    });

    collector.on('end', collected => {
      if (collected.size === 0) {
        const timeoutEmbed = new MessageEmbed()
          .setColor('#ff0000')
          .setDescription('انتهت فترة التفاعل مع القائمة.');
        sentMessage.edit({ embeds: [timeoutEmbed], components: [] });
      }
    });
  } else if (command === 'status') {
    if (!owners.includes(message.author.id)) return message.react('❌');

    const guildId = message.guild.id;
    const protectionEnabled = await dbq.get(`protectionEnabled_${guildId}`) || false;
    const protectionStatus = protectionEnabled ? 'مفعلة' : 'معطلة';

    const logChannelId = await dbq.get(`logChannel_${guildId}`);
    const logChannelMention = logChannelId ? `<#${logChannelId}>` : 'غير محدد';

    const embed = new MessageEmbed()
      .setThumbnail("https://media.discordapp.net/attachments/1261416557528092693/1263050250986328125/Blue_Modern_Technology__Gaming_Logo_93.png?ex=6698d2b6&is=66978136&hm=bed42a880774186fb36de8f9fa84bf9c3e6dd474e5f18767100b9a9be7012a5a&=&format=webp&quality=lossless&width=350&height=350")
      .setTitle('حالة الحماية والحدود')
      .addField('الحماية', protectionStatus, true)
      .addField('قناة السجل', logChannelMention, true);

    for (const type of Object.keys(maxLimits)) {
      const limit = await dbq.get(`maxLimit_${guildId}_${type}`) || 'غير محدد';
      embed.addField(type, limit.toString(), true);
    }

    message.channel.send({ embeds: [embed] });
  }
});

// أمر setpunishment
client.on('messageCreate', async (message) => {
  if (!message.content.startsWith('setpunishment') || message.author.bot) return;

  const args = message.content.split(' ').slice(1);
  const punishmentType = args[0]?.toLowerCase();

  // Validate punishment type
  if (['ban', 'kick', 'remove_roles'].includes(punishmentType)) {
    const guildId = message.guild.id;
    await dbq.set(`punishment_${guildId}`, punishmentType);
    message.channel.send(`تم تعيين العقوبة المختارة: **${punishmentType}**. سيتم تطبيقها عند تخطي الحد الاقصى.`);
  } else {
    message.channel.send('يرجى اختيار عقوبة صحيحة: `ban`, `kick`, أو `remove_roles`.');
  }
});

// الأحداث المختلفة للحماية
client.on('guildMemberUpdate', async (oldMember, newMember) => {
  // تحقق من أن الحماية مفعلة
  const guildId = newMember.guild.id;
  const isProtectionEnabled = await dbq.get(`protectionEnabled_${guildId}`) || false;
  if (!isProtectionEnabled) return;

  // تحقق من إضافة الأدوار
  if (oldMember.roles.cache.size < newMember.roles.cache.size) {
    const addedRoles = newMember.roles.cache.filter(role => !oldMember.roles.cache.has(role.id));
    const auditLogs = await newMember.guild.fetchAuditLogs({ type: "GUILD_MEMBER_UPDATE" });
    const entry = auditLogs.entries.first();
    if (!entry) return;

    const executor = entry.executor;
    if (executor.id === client.user.id) return;

    // تحقق من أن الشخص الذي أعطى الأدوار ليس في القائمة المستثناة
    let bypassedMembers = await dbq.get(`bypassedMembers_${guildId}`) || [];
    if (bypassedMembers.includes(executor.id)) return;

    // إزالة جميع الأدوار من الشخص الذي أعطى الأدوار
    const executorMember = await newMember.guild.members.fetch(executor.id);
    try {
      await executorMember.roles.set([]);

      // إزالة الأدوار الجديدة من المستلم
      const rolesToKeep = newMember.roles.cache.filter(role => !addedRoles.has(role.id));
      await newMember.roles.set(rolesToKeep);

      // تسجيل الحدث في قناة السجلات
      const logChannelId = await dbq.get(`logChannel_${guildId}`);
      const logChannel = newMember.guild.channels.cache.get(logChannelId);
      const currentDateTime = moment().format('dddd, MMMM Do YYYY, h:mm:ss A');
      const oldMessage = `Date and Time: ${currentDateTime}`;

      if (logChannel) {
        const embed = new MessageEmbed()
          .setThumbnail('https://i.top4top.io/p_3140f5wyb1.png')
          .setTitle('Roles Server is in Danger')
          .setColor('#5c5e64')
          .setTimestamp()
          .setDescription(`**Reason : تم سحب جميع صلاحياته بسبب إعطاء الأدوار أكثر من مرة**\n**User :** <@${executor.id}>\n\`\`\`${oldMessage}\`\`\``);
        logChannel.send({ embeds: [embed] });
      }
    } catch (error) {
      console.error('Error removing roles:', error);
    }
  }
});

client.on('guildUpdate', async (oldGuild, newGuild) => {
  const guildId = newGuild.id;
  const isProtectionEnabled = await dbq.get(`protectionEnabled_${guildId}`) || false;
  if (!isProtectionEnabled) return;

  const auditLogs = await newGuild.fetchAuditLogs({ type: "GUILD_UPDATE" });
  const entry = auditLogs.entries.first();
  const executor = entry.executor;

  // تجاهل الأفعال التي قام بها البوت نفسه
  if (executor.id === client.user.id) return;

  const actionType = 'guildUpdate';
  const limit = await dbq.get(`maxLimit_${guildId}_${actionType}`) || maxLimits[actionType];

  if (!actionCounts.has(executor.id)) {
    actionCounts.set(executor.id, new Map());
  }

  const userActions = actionCounts.get(executor.id);
  const currentCount = userActions.get(actionType) || 0;

  if (currentCount >= limit) {
    // تجاوز الحد المسموح، استرجاع الإعدادات كما كانت
    let bypassedMembers = await dbq.get(`bypassedMembers_${guildId}`) || [];
    if (bypassedMembers.includes(executor.id)) return;

    const member = await newGuild.members.fetch(executor.id);
    await member.roles.set([]);

    const logChannelId = await dbq.get(`logChannel_${guildId}`);
    const logChannel = newGuild.channels.cache.get(logChannelId);

    const currentDateTime = moment().format('dddd, MMMM Do YYYY, h:mm:ss A');
    const oldMessage = `Date and Time: ${currentDateTime}`;

    if (logChannel) {
      const embed = new MessageEmbed()
        .setThumbnail('https://i.top4top.io/p_3140f5wyb1.png')
        .setTitle('Guild Update is in Danger')
        .setColor('#5c5e64')
        .setTimestamp()
        .setDescription(`**Reason :  تم سحب جميع صلاحياته بسبب تغييره باعدادات السيرفر.!** 
    **User :** <@${executor.id}>
    \`\`\`${oldMessage}\`\`\``);
      logChannel.send({ embeds: [embed], content: `@everyone` });
    }

    // استعادة إعدادات السيرفر الأصلية
    try {
      if (oldGuild.name !== newGuild.name) {
        await newGuild.setName(oldGuild.name);
      }
      if (oldGuild.icon !== newGuild.icon) {
        await newGuild.setIcon(null);
        setTimeout(async () => {
          await newGuild.setIcon(oldGuild.iconURL());
        }, 1000);
      }
      if (oldGuild.banner !== newGuild.banner) {
        await newGuild.setBanner(null);
        setTimeout(async () => {
          await newGuild.setBanner(oldGuild.bannerURL());
        }, 1000);
      }
    } catch (error) {
      console.error('حدث خطأ أثناء إعادة تعيين الأفتار أو البنر:', error);
    }
    return;
  }

  userActions.set(actionType, currentCount + 1);
});

client.on('guildBanAdd', async (guild, user) => {
  const guildId = guild.id;
  const isProtectionEnabled = await dbq.get(`protectionEnabled_${guildId}`) || false;
  if (!isProtectionEnabled) return;

  const auditLogs = await guild.fetchAuditLogs({ type: "MEMBER_BAN_ADD" });
  const entry = auditLogs.entries.first();
  if (!entry) return;

  const executor = entry.executor;
  if (executor.id === client.user.id) return;

  const actionType = 'MemberBanAdd';
  const limit = await dbq.get(`maxLimit_${guildId}_${actionType}`) || maxLimits[actionType];

  // Ensure user action tracking is in place
  if (!actionCounts.has(executor.id)) {
    actionCounts.set(executor.id, new Map());
  }

  const userActions = actionCounts.get(executor.id);
  const currentCount = userActions.get(actionType) || 0;

  if (currentCount >= limit) {
    let bypassedMembers = await dbq.get(`bypassedMembers_${guildId}`) || [];
    if (bypassedMembers.includes(executor.id)) return;

    const executorMember = await guild.members.fetch(executor.id);
    const punishmentType = await dbq.get(`punishment_${guildId}`) || 'none';

    // Apply the punishment based on the selected type
    if (punishmentType === 'ban') {
      await executorMember.ban({ reason: 'Exceeded action limit' })
        .then(() => console.log(`Banned ${executor.id} for exceeding limit.`));
    } else if (punishmentType === 'kick') {
      await executorMember.kick('Exceeded action limit')
        .then(() => console.log(`Kicked ${executor.id} for exceeding limit.`));
    } else if (punishmentType === 'remove_roles') {
      await executorMember.roles.set([])
        .then(() => console.log(`Removed roles from ${executor.id} for exceeding limit.`));
    }

    const logChannelId = await dbq.get(`logChannel_${guildId}`);
    const logChannel = guild.channels.cache.get(logChannelId);
    const currentDateTime = moment().format('dddd, MMMM Do YYYY, h:mm:ss A');
    const oldMessage = `Date and Time: ${currentDateTime}`;

    if (logChannel) {
      const embed = new MessageEmbed()
        .setThumbnail('https://i.top4top.io/p_3140f5wyb1.png')
        .setTitle('Ban is in Danger')
        .setColor('#5c5e64')
        .setTimestamp()
        .setDescription(`**Reason: تم حظر العضو بسبب تعديه الحد الاقصى .!** 
        **User:** <@${executor.id}>
        \`\`\`${oldMessage}\`\`\``);
      logChannel.send({ embeds: [embed], content: `@everyone` });
    }

    return;
  }

  // Increment the user actions count
  userActions.set(actionType, currentCount + 1);
});

client.on('guildMemberRemove', async (member) => {
  const guildId = member.guild.id;
  const isProtectionEnabled = await dbq.get(`protectionEnabled_${guildId}`) || false;
  if (!isProtectionEnabled) return;

  const auditLogs = await member.guild.fetchAuditLogs({ type: "MEMBER_KICK" });
  const entry = auditLogs.entries.first();
  if (!entry) return;

  const executor = entry.executor;
  if (executor.id === client.user.id) return;

  const actionType = 'MemberKick';
  const limit = await dbq.get(`maxLimit_${guildId}_${actionType}`) || maxLimits[actionType];

  // Ensure actionCounts is defined and used to track executor's actions
  if (!actionCounts.has(executor.id)) {
    actionCounts.set(executor.id, new Map());
  }

  const userActions = actionCounts.get(executor.id);
  const currentCount = userActions.get(actionType) || 0;

  if (currentCount >= limit) {
    let bypassedMembers = await dbq.get(`bypassedMembers_${guildId}`) || [];
    if (bypassedMembers.includes(executor.id)) return;

    const executorMember = await member.guild.members.fetch(executor.id);
    const punishmentType = await dbq.get(`punishment_${guildId}`) || 'none';

    // Apply the punishment based on the selected type
    if (punishmentType === 'ban') {
      await executorMember.ban({ reason: 'Exceeded action limit' })
        .then(() => console.log(`Banned ${executor.id} for exceeding limit.`));
    } else if (punishmentType === 'kick') {
      await executorMember.kick('Exceeded action limit')
        .then(() => console.log(`Kicked ${executor.id} for exceeding limit.`));
    } else if (punishmentType === 'remove_roles') {
      await executorMember.roles.set([])
        .then(() => console.log(`Removed roles from ${executor.id} for exceeding limit.`));
    }

    const logChannelId = await dbq.get(`logChannel_${guildId}`);
    const logChannel = member.guild.channels.cache.get(logChannelId);
    const currentDateTime = moment().format('dddd, MMMM Do YYYY, h:mm:ss A');
    const oldMessage = `Date and Time: ${currentDateTime}`;

    if (logChannel) {
      const embed = new MessageEmbed()
        .setThumbnail('https://i.top4top.io/p_3140f5wyb1.png')
        .setTitle('Kick is in Danger')
        .setColor('#5c5e64')
        .setTimestamp()
        .setDescription(`**Reason : تم طرد العضو بسبب تعديه الحد الاقصى .!** 
        **User :** <@${executor.id}>
        \`\`\`${oldMessage}\`\`\``);
      logChannel.send({ embeds: [embed], content: `@everyone` });
    }

    return;
  }

  // Increment the user actions count
  userActions.set(actionType, currentCount + 1);
});

client.on('channelUpdate', async (oldChannel, newChannel) => {
  const guildId = newChannel.guild.id;
  const isProtectionEnabled = await dbq.get(`protectionEnabled_${guildId}`) || false;
  if (!isProtectionEnabled) return;

  const auditLogs = await newChannel.guild.fetchAuditLogs({ type: "CHANNEL_UPDATE" });
  const entry = auditLogs.entries.first();
  if (!entry) return;

  const executor = entry.executor;

  // Ignore actions made by the bot itself
  if (executor.id === client.user.id) return;

  const actionType = 'channelUpdate';
  const limit = await dbq.get(`maxLimit_${guildId}_${actionType}`) || maxLimits[actionType];

  if (!actionCounts.has(executor.id)) {
    actionCounts.set(executor.id, new Map());
  }

  const userActions = actionCounts.get(executor.id);
  const currentCount = userActions.get(actionType) || 0;

  if (currentCount >= limit) {
    // تجاوز الحد المسموح، استرجاع الإعدادات كما كانت

    if (newChannel.type === 'GUILD_TEXT' || newChannel.type === 'GUILD_VOICE') {
      if (recentExecutions.has(newChannel.id)) return;
      recentExecutions.add(newChannel.id);

      try {
        await newChannel.edit({
          name: oldChannel.name,
          topic: oldChannel.topic,
          nsfw: oldChannel.nsfw,
          bitrate: oldChannel.bitrate,
          userLimit: oldChannel.userLimit,
          parent: oldChannel.parent,
          permissionOverwrites: oldChannel.permissionOverwrites.cache
        }, 'Protection mechanism: Reverting channel changes.');

        const logChannelId = await dbq.get(`logChannel_${guildId}`);
        const logChannel = newChannel.guild.channels.cache.get(logChannelId);

        const currentDateTime = moment().format('dddd, MMMM Do YYYY, h:mm:ss A');
        const oldMessage = `Date and Time: ${currentDateTime}`;

        if (logChannel) {
          const embed = new MessageEmbed()
            .setThumbnail('https://i.top4top.io/p_3140f5wyb1.png')
            .setTitle(newChannel.type === 'GUILD_TEXT' ? 'Text Channel Update is in Danger' : 'Voice Channel Update is in Danger')
            .setColor('#5c5e64')
            .setTimestamp()
            .setDescription(`**Reason : توجد تغييرات في شات او روم .!**\n**Channel :** <#${newChannel.id}>\n${oldMessage}`);
          logChannel.send({ embeds: [embed], content: `@everyone` });
        }
        setTimeout(() => recentExecutions.delete(newChannel.id), 2000);
      } catch (error) {
        console.error('Error reverting channel changes:', error);
      }
    }
    return;
  }

  userActions.set(actionType, currentCount + 1);
});

client.on('roleDelete', async (role) => {
  const guildId = role.guild.id;
  const isProtectionEnabled = await dbq.get(`protectionEnabled_${guildId}`) || false;
  if (!isProtectionEnabled) return;

  const auditLogs = await role.guild.fetchAuditLogs({ type: "ROLE_DELETE" });
  const entry = auditLogs.entries.first();
  if (!entry) return;

  const executor = entry.executor;

  // Ignore actions made by the bot itself
  if (executor.id === client.user.id) return;

  const actionType = 'roleDelete';
  const limit = await dbq.get(`maxLimit_${guildId}_${actionType}`) || maxLimits[actionType];

  if (!actionCounts.has(executor.id)) {
    actionCounts.set(executor.id, new Map());
  }

  const userActions = actionCounts.get(executor.id);
  const currentCount = userActions.get(actionType) || 0;

  if (currentCount >= limit) {
    // تجاوز الحد المسموح، استرجاع الإعدادات كما كانت
    let bypassedMembers = await dbq.get(`bypassedMembers_${guildId}`) || [];
    if (bypassedMembers.includes(executor.id)) return;

    const member = await role.guild.members.fetch(executor.id);

    // Check bot permissions
    if (!role.guild.me.permissions.has('MANAGE_ROLES')) {
      console.log('Bot lacks Manage Roles permission');
      return;
    }

    const rolePosition = role.position;

    await member.roles.set([]);

    const logChannelId = await dbq.get(`logChannel_${guildId}`);
    const logChannel = role.guild.channels.cache.get(logChannelId);

    const currentDateTime = moment().format('dddd, MMMM Do YYYY, h:mm:ss A');
    const oldMessage = `Date and Time: ${currentDateTime}`;

    if (logChannel) {
      const embed = new MessageEmbed()
        .setThumbnail('https://i.top4top.io/p_3140f5wyb1.png')
        .setTitle('Role Delete is in Danger')
        .setColor('#5c5e64')
        .setTimestamp()
        .setDescription(`**Reason : لقد تم سحب جميع صلاحياته بسبب تعديه الحد الاقصى .!**\n**User :** <@${executor.id}>\n${oldMessage}`);
      logChannel.send({ embeds: [embed], content: `@everyone` });
    }

    const newRole = await role.guild.roles.create({
      name: role.name,
      color: role.color,
      hoist: role.hoist,
      permissions: role.permissions,
      mentionable: role.mentionable,
      position: rolePosition
    });

    await newRole.setPosition(rolePosition);
    return;
  }

  userActions.set(actionType, currentCount + 1);
});

client.on('roleCreate', async (role) => {
  const guildId = role.guild.id;
  const isProtectionEnabled = await dbq.get(`protectionEnabled_${guildId}`) || false;
  if (!isProtectionEnabled) return;

  const actionType = 'roleCreate';
  const limit = await dbq.get(`maxLimit_${guildId}_${actionType}`) || maxLimits[actionType];

  // Fetch audit logs to get the executor
  const auditLogs = await role.guild.fetchAuditLogs({ type: 'ROLE_CREATE', limit: 1 });
  const auditEntry = auditLogs.entries.first();
  const executor = auditEntry.executor;

  if (executor.id === client.user.id) return;

  if (!actionCounts.has(executor.id)) {
    actionCounts.set(executor.id, new Map());
  }

  const userActions = actionCounts.get(executor.id);
  const currentCount = userActions.get(actionType) || 0;

  if (currentCount >= limit) {
    // تجاوز الحد المسموح، استرجاع الإعدادات كما كانت
    let bypassedMembers = await dbq.get(`bypassedMembers_${guildId}`) || [];
    if (bypassedMembers.includes(executor.id)) return;

    const member = await role.guild.members.fetch(executor.id);

    // Check bot permissions
    if (!role.guild.me.permissions.has('MANAGE_ROLES')) {
      console.log('Bot lacks Manage Roles permission');
      return;
    }

    await member.roles.set([]);

    const logChannelId = await dbq.get(`logChannel_${guildId}`);
    const logChannel = role.guild.channels.cache.get(logChannelId);

    const currentDateTime = moment().format('dddd, MMMM Do YYYY, h:mm:ss A');
    const oldMessage = `Date and Time: ${currentDateTime}`;

    if (logChannel) {
      const embed = new MessageEmbed()
        .setThumbnail('https://i.top4top.io/p_3140f5wyb1.png')
        .setTitle('Role Create is in Danger')
        .setColor('#5c5e64')
        .setTimestamp()
        .setDescription(`**Reason : لقد تم سحب جميع صلاحياته بسبب تعديه الحد الاقصى .!**\n**User :** <@${executor.id}>\n${oldMessage}`);
      logChannel.send({ embeds: [embed], content: `@everyone` });
    }

    const newRole = await role.guild.roles.create({
      name: role.name,
      color: role.color,
      hoist: role.hoist,
      permissions: role.permissions,
      mentionable: role.mentionable
    });

    return;
  }

  userActions.set(actionType, currentCount + 1);
});

client.on('roleUpdate', async (oldRole, newRole) => {
  const guildId = newRole.guild.id;
  const isProtectionEnabled = await dbq.get(`protectionEnabled_${guildId}`) || false;
  if (!isProtectionEnabled) return;

  const actionType = 'roleUpdate';
  const limit = await dbq.get(`maxLimit_${guildId}_${actionType}`) || maxLimits[actionType];

  // Fetch audit logs to get the executor
  const auditLogs = await newRole.guild.fetchAuditLogs({ type: 'ROLE_UPDATE', limit: 1 });
  const auditEntry = auditLogs.entries.first();
  const executor = auditEntry.executor;

  if (executor.id === client.user.id) return;

  if (!actionCounts.has(executor.id)) {
    actionCounts.set(executor.id, new Map());
  }

  const userActions = actionCounts.get(executor.id);
  const currentCount = userActions.get(actionType) || 0;

  if (currentCount >= limit) {
    // تجاوز الحد المسموح، استرجاع الإعدادات كما كانت
    let bypassedMembers = await dbq.get(`bypassedMembers_${guildId}`) || [];
    if (bypassedMembers.includes(executor.id)) return;

    const member = await newRole.guild.members.fetch(executor.id);

    await member.roles.set([]);

    try {
      await newRole.setPermissions(oldRole.permissions);
    } catch (error) {
      console.error('Error resetting permissions:', error);
    }

    const logChannelId = await dbq.get(`logChannel_${guildId}`);
    const logChannel = newRole.guild.channels.cache.get(logChannelId);

    const currentDateTime = moment().format('dddd, MMMM Do YYYY, h:mm:ss A');
    const oldMessage = `Date and Time: ${currentDateTime}`;

    if (logChannel) {
      const embed = new MessageEmbed()
        .setThumbnail('https://i.top4top.io/p_3140f5wyb1.png')
        .setTitle('Role Update is in Danger')
        .setColor('#5c5e64')
        .setTimestamp()
        .setDescription(`**Reason : لقد تم سحب جميع صلاحياته بسبب تعديه الحد الاقصى.!** 
        **User :** <@${executor.id}>
        \`\`\`${oldMessage}\`\`\``);

      logChannel.send({ embeds: [embed], content: `@everyone` });
    }
  }

  userActions.set(actionType, currentCount + 1);
});

client.on('channelDelete', async (channel) => {
  const guildId = channel.guild.id;
  const isProtectionEnabled = await dbq.get(`protectionEnabled_${guildId}`) || false;
  if (!isProtectionEnabled) return;

  const actionType = 'channelDelete';
  const limit = await dbq.get(`maxLimit_${guildId}_${actionType}`) || maxLimits[actionType];

  // Fetch audit logs to get the executor
  const auditLogs = await channel.guild.fetchAuditLogs({ type: 'CHANNEL_DELETE', limit: 1 });
  const auditEntry = auditLogs.entries.first();

  if (!auditEntry) return; // If there's no relevant audit log entry, exit

  const executor = auditEntry.executor;

  if (!actionCounts.has(executor.id)) {
    actionCounts.set(executor.id, new Map());
  }

  const userActions = actionCounts.get(executor.id);
  const currentCount = userActions.get(actionType) || 0;

  if (currentCount >= limit) {
    // تجاوز الحد المسموح، استرجاع الإعدادات كما كانت
    let bypassedMembers = await dbq.get(`bypassedMembers_${guildId}`) || [];
    if (bypassedMembers.includes(executor.id)) return;

    const member = await channel.guild.members.fetch(executor.id);

    try {
      await member.roles.set([]);

      const logChannelId = await dbq.get(`logChannel_${guildId}`);
      const logChannel = channel.guild.channels.cache.get(logChannelId);

      const currentDateTime = moment().format('dddd, MMMM Do YYYY, h:mm:ss A');
      const oldMessage = `Date and Time: ${currentDateTime}`;

      if (logChannel) {
        const embed = new MessageEmbed()
          .setThumbnail('https://i.top4top.io/p_3140f5wyb1.png')
          .setTitle('Channel Delete is in Danger')
          .setColor('#5c5e64')
          .setTimestamp()
          .setDescription(`**Reason : لقد تم سحب جميع صلاحياته بسبب تعديه الحد الاقصى .!**\n**User :** <@${executor.id}>\n${oldMessage}`);
        logChannel.send({ embeds: [embed], content: `@everyone` });
      }
    } catch (error) {
      console.error('Error recreating channel:', error);
    }
  }

  userActions.set(actionType, currentCount + 1);
});

client.on('channelCreate', async (channel) => {
  const guildId = channel.guild.id;
  const isProtectionEnabled = await dbq.get(`protectionEnabled_${guildId}`) || false;
  if (!isProtectionEnabled) return;

  const actionType = 'channelCreate';
  const limit = await dbq.get(`maxLimit_${guildId}_${actionType}`) || maxLimits[actionType];

  // Fetch audit logs to get the executor
  const auditLogs = await channel.guild.fetchAuditLogs({ type: 'CHANNEL_CREATE', limit: 1 });
  const auditEntry = auditLogs.entries.first();

  if (!auditEntry) return; // If there's no relevant audit log entry, exit

  const executor = auditEntry.executor;

  if (!actionCounts.has(executor.id)) {
    actionCounts.set(executor.id, new Map());
  }

  const userActions = actionCounts.get(executor.id);
  const currentCount = userActions.get(actionType) || 0;

  if (currentCount >= limit) {
    // تجاوز الحد المسموح، استرجاع الإعدادات كما كانت
    let bypassedMembers = await dbq.get(`bypassedMembers_${guildId}`) || [];
    if (bypassedMembers.includes(executor.id)) return;

    const member = await channel.guild.members.fetch(executor.id);

    try {
      await member.roles.set([]);

      const logChannelId = await dbq.get(`logChannel_${guildId}`);
      const logChannel = channel.guild.channels.cache.get(logChannelId);

      const currentDateTime = moment().format('dddd, MMMM Do YYYY, h:mm:ss A');
      const oldMessage = `Date and Time: ${currentDateTime}`;

      if (logChannel) {
        const embed = new MessageEmbed()
          .setThumbnail('https://i.top4top.io/p_3140f5wyb1.png')
          .setTitle('Channel Create is in Danger')
          .setColor('#5c5e64')
          .setTimestamp()
          .setDescription(`**Reason : لقد تم سحب جميع صلاحياته بسبب تعديه الحد الاقصى. !**\n**User :** <@${executor.id}>\n${oldMessage}`);
        logChannel.send({ embeds: [embed], content: `@everyone` });
      }
    } catch (error) {
      console.error('Error cloning channel:', error);
    }
  }

  userActions.set(actionType, currentCount + 1);
});

// تعديل الجزء المسؤول عن التعامل مع الأخطاء
process.on("unhandledRejection", (reason, promise) => {
  console.error("Unhandled Rejection at:", promise, "reason:", reason);
});

process.on("uncaughtException", (err, origin) => {
  console.error("Uncaught Exception:", err, "origin:", origin);
});

process.on("uncaughtExceptionMonitor", (err, origin) => {
  console.error("Uncaught Exception Monitor:", err, "origin:", origin);
});

process.on("multipleResolves", (type, promise, reason) => {
  console.error("Multiple Resolves:", type, "promise:", promise, "reason:", reason);
});

module.exports = client;