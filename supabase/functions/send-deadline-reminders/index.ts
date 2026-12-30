// =============================================================================
// Supabase Edge Function: send-deadline-reminders
// Görevlerin bitiş tarihinden (end_date) 1 gün önce (ör. 31 Aralık -> 30 Aralık
// 09:00 TR) çalışma alanı üyelerine hatırlatma e-postası gönderir.
// Kişisel ve ortak (shared) çalışma alanlarını destekler.
// PostgreSQL pg_cron + pg_net tarafından günlük olarak tetiklenir.
// =============================================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// --- Tipler ---
interface RequestPayload {
  /** İsteğe bağlı test parametresi (YYYY-MM-DD). Verilmezse TR saatine göre yarın kullanılır. */
  target_date?: string;
  /** true ise e-posta gönderilmez ve log tablosuna yazılmaz; sadece önizleme döner. */
  dry_run?: boolean;
}

interface TaskRow {
  id: string;
  title: string;
  status: string;
  group_id: string;
  parent_id: string | null;
  start_date: string | null;
  end_date: string | null;
}

interface GroupRow {
  id: string;
  workspace_id: string;
  name: string;
}

interface WorkspaceRow {
  id: string;
  name: string;
  type: string | null;
  owner_id: string | null;
}

interface MemberRow {
  workspace_id: string;
  user_id: string;
}

interface ProfileRow {
  id: string;
  email: string;
}

interface TaskUserStatusRow {
  task_id: string;
  user_id: string;
  status: string;
}

interface ReminderLogRow {
  task_id: string;
  recipient_email: string;
}

interface PendingNotification {
  taskId: string;
  taskTitle: string;
  taskType: "Görev" | "Alt Görev";
  parentTitle: string;
  workspaceName: string;
  groupName: string;
  targetDate: string;
  startDate: string | null;
  recipientEmail: string;
}

// --- Sabitler ---
const TIMEZONE = "Europe/Istanbul";
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

// --- Ana İşleyici ---
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
      },
    });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Yalnızca POST isteği kabul edilir" }, 405);
  }

  try {
    let payload: RequestPayload = {};
    try {
      const text = await req.text();
      if (text.trim()) {
        payload = JSON.parse(text) as RequestPayload;
      }
    } catch {
      return jsonResponse({ error: "Geçersiz JSON gövdesi" }, 400);
    }

    const dryRun = payload.dry_run === true;
    const targetDate = payload.target_date ?? getTomorrowDateInTimezone(TIMEZONE);

    if (!DATE_REGEX.test(targetDate)) {
      return jsonResponse(
        { error: "target_date YYYY-MM-DD formatında olmalıdır", received: targetDate },
        400
      );
    }

    console.log(
      `[send-deadline-reminders] Hedef tarih: ${targetDate} (dry_run=${dryRun})`
    );

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const resendApiKey = Deno.env.get("RESEND_API_KEY");

    if (!supabaseUrl || !serviceRoleKey) {
      console.error("SUPABASE_URL veya SUPABASE_SERVICE_ROLE_KEY eksik");
      return jsonResponse({ error: "Supabase ortam değişkenleri eksik" }, 500);
    }

    if (!dryRun && !resendApiKey) {
      console.error("RESEND_API_KEY tanımlı değil");
      return jsonResponse({ error: "RESEND_API_KEY tanımlı değil" }, 500);
    }

    // Admin istemcisi RLS politikalarını atlayarak tüm görevleri tarar
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // 1. Bitiş tarihi (end_date) hedef tarihe eşit olan görevleri getir
    const { data: tasksRaw, error: tasksErr } = await supabase
      .from("tasks")
      .select("id, title, status, group_id, parent_id, start_date, end_date")
      .eq("end_date", targetDate);

    if (tasksErr) {
      console.error("Görevler alınamadı:", tasksErr);
      return jsonResponse({ error: "Görevler alınamadı", details: tasksErr.message }, 500);
    }

    const tasks = (tasksRaw ?? []) as TaskRow[];
    if (tasks.length === 0) {
      console.log(`[send-deadline-reminders] ${targetDate} için görev bulunamadı.`);
      return jsonResponse({
        success: true,
        targetDate,
        dryRun,
        tasksMatched: 0,
        sentCount: 0,
      });
    }

    // 2. İlgili grupları ve çalışma alanlarını toplu çek
    const groupIds = Array.from(new Set(tasks.map((t) => t.group_id)));
    const { data: groupsRaw, error: groupsErr } = await supabase
      .from("task_groups")
      .select("id, workspace_id, name")
      .in("id", groupIds);

    if (groupsErr) {
      console.error("Gruplar alınamadı:", groupsErr);
      return jsonResponse({ error: "Gruplar alınamadı", details: groupsErr.message }, 500);
    }

    const groups = (groupsRaw ?? []) as GroupRow[];
    const groupById = new Map<string, GroupRow>(groups.map((g) => [g.id, g]));

    const workspaceIds = Array.from(new Set(groups.map((g) => g.workspace_id)));
    if (workspaceIds.length === 0) {
      return jsonResponse({
        success: true,
        targetDate,
        dryRun,
        tasksMatched: tasks.length,
        sentCount: 0,
      });
    }

    const [workspacesRes, membersRes, userStatusesRes, existingLogsRes] = await Promise.all([
      supabase
        .from("workspaces")
        .select("id, name, type, owner_id")
        .in("id", workspaceIds),
      supabase
        .from("workspace_members")
        .select("workspace_id, user_id")
        .in("workspace_id", workspaceIds),
      supabase
        .from("task_user_statuses")
        .select("task_id, user_id, status")
        .in("task_id", tasks.map((t) => t.id)),
      supabase
        .from("task_reminder_logs")
        .select("task_id, recipient_email")
        .eq("target_date", targetDate)
        .in("task_id", tasks.map((t) => t.id)),
    ]);

    if (workspacesRes.error) {
      console.error("Çalışma alanları alınamadı:", workspacesRes.error);
      return jsonResponse(
        { error: "Çalışma alanları alınamadı", details: workspacesRes.error.message },
        500
      );
    }

    if (membersRes.error) {
      console.error("Çalışma alanı üyeleri alınamadı:", membersRes.error);
      return jsonResponse(
        { error: "Çalışma alanı üyeleri alınamadı", details: membersRes.error.message },
        500
      );
    }

    if (userStatusesRes.error) {
      console.error("Kişi bazlı durumlar alınamadı:", userStatusesRes.error);
      return jsonResponse(
        { error: "Kişi bazlı durumlar alınamadı", details: userStatusesRes.error.message },
        500
      );
    }

    if (existingLogsRes.error) {
      console.error("Hatırlatma logları alınamadı:", existingLogsRes.error);
      return jsonResponse(
        { error: "Hatırlatma logları alınamadı", details: existingLogsRes.error.message },
        500
      );
    }

    const workspaces = (workspacesRes.data ?? []) as WorkspaceRow[];
    const workspaceById = new Map<string, WorkspaceRow>(
      workspaces.map((w) => [w.id, w])
    );

    // Çalışma alanı bazlı üye kimlikleri
    const memberIdsByWorkspace = new Map<string, Set<string>>();
    const allUserIds = new Set<string>();

    for (const ws of workspaces) {
      const userSet = new Set<string>();
      if (ws.owner_id) {
        userSet.add(ws.owner_id);
        allUserIds.add(ws.owner_id);
      }
      memberIdsByWorkspace.set(ws.id, userSet);
    }

    for (const member of (membersRes.data ?? []) as MemberRow[]) {
      if (!member.user_id) continue;
      let userSet = memberIdsByWorkspace.get(member.workspace_id);
      if (!userSet) {
        userSet = new Set<string>();
        memberIdsByWorkspace.set(member.workspace_id, userSet);
      }
      userSet.add(member.user_id);
      allUserIds.add(member.user_id);
    }

    if (allUserIds.size === 0) {
      return jsonResponse({
        success: true,
        targetDate,
        dryRun,
        tasksMatched: tasks.length,
        sentCount: 0,
      });
    }

    // 3. Kullanıcı e-postalarını ve alt görevlerin üst başlıklarını çek
    const parentIds = Array.from(
      new Set(tasks.map((t) => t.parent_id).filter((id): id is string => Boolean(id)))
    );

    const [profilesRes, parentsRes] = await Promise.all([
      supabase
        .from("profiles")
        .select("id, email")
        .in("id", Array.from(allUserIds)),
      parentIds.length > 0
        ? supabase.from("tasks").select("id, title").in("id", parentIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (profilesRes.error) {
      console.error("Profiller alınamadı:", profilesRes.error);
      return jsonResponse(
        { error: "Profiller alınamadı", details: profilesRes.error.message },
        500
      );
    }

    const emailByUserId = new Map<string, string>();
    for (const profile of (profilesRes.data ?? []) as ProfileRow[]) {
      if (profile.email && !profile.email.endsWith("@manual.local")) {
        emailByUserId.set(profile.id, profile.email);
      }
    }

    const parentTitleById = new Map<string, string>();
    for (const parent of (parentsRes.data ?? []) as Array<{ id: string; title: string }>) {
      parentTitleById.set(parent.id, parent.title);
    }

    // Ortak çalışma alanları için kişi bazlı durum haritası: `${task_id}:${user_id}` -> status
    const userStatusMap = new Map<string, string>();
    for (const row of (userStatusesRes.data ?? []) as TaskUserStatusRow[]) {
      userStatusMap.set(`${row.task_id}:${row.user_id}`, row.status);
    }

    // Daha önce gönderilmiş hatırlatmalar: `${task_id}:${recipient_email}`
    const alreadySentSet = new Set<string>();
    for (const log of (existingLogsRes.data ?? []) as ReminderLogRow[]) {
      alreadySentSet.add(`${log.task_id}:${log.recipient_email}`);
    }

    // 4. Gönderilecek bildirim listesini oluştur
    const notifications: PendingNotification[] = [];

    for (const task of tasks) {
      const group = groupById.get(task.group_id);
      if (!group) continue;

      const workspace = workspaceById.get(group.workspace_id);
      if (!workspace) continue;

      const isShared = workspace.type === "shared";

      // Kişisel çalışma alanında görev tamamlandıysa hatırlatma gönderme
      if (!isShared && task.status === "done") {
        continue;
      }

      const memberIds = memberIdsByWorkspace.get(workspace.id);
      if (!memberIds || memberIds.size === 0) continue;

      const seenEmailsForTask = new Set<string>();
      const taskType: "Görev" | "Alt Görev" = task.parent_id ? "Alt Görev" : "Görev";
      const parentTitle = task.parent_id
        ? parentTitleById.get(task.parent_id) ?? "Üst Görev"
        : "";

      for (const userId of memberIds) {
        // Ortak çalışma alanında görevi kendi adına 'done' yapan üyeyi atla
        if (isShared) {
          const userStatus = userStatusMap.get(`${task.id}:${userId}`) ?? "todo";
          if (userStatus === "done") {
            continue;
          }
        }

        const email = emailByUserId.get(userId);
        if (!email || seenEmailsForTask.has(email)) continue;

        if (alreadySentSet.has(`${task.id}:${email}`)) {
          continue;
        }

        seenEmailsForTask.add(email);
        notifications.push({
          taskId: task.id,
          taskTitle: task.title,
          taskType,
          parentTitle,
          workspaceName: workspace.name,
          groupName: group.name,
          targetDate,
          startDate: task.start_date,
          recipientEmail: email,
        });
      }
    }

    if (dryRun) {
      return jsonResponse({
        success: true,
        targetDate,
        dryRun: true,
        tasksMatched: tasks.length,
        notificationsCount: notifications.length,
        preview: notifications.map((n) => ({
          taskId: n.taskId,
          taskTitle: n.taskTitle,
          workspaceName: n.workspaceName,
          recipientEmail: n.recipientEmail,
        })),
      });
    }

    // 5. Resend API ile hatırlatma e-postalarını gönder ve logla
    let sentCount = 0;
    let failCount = 0;
    const errors: Array<{ taskId: string; email: string; error: string }> = [];
    const logsToInsert: Array<{
      task_id: string;
      recipient_email: string;
      target_date: string;
    }> = [];

    const formattedTargetDate = formatTurkishDate(targetDate);

    await Promise.allSettled(
      notifications.map(async (item) => {
        const subject = `[${item.workspaceName}] Hatırlatma: Yarın teslim tarihi — ${item.taskTitle}`;
        const html = buildReminderEmailHtml({
          workspaceName: item.workspaceName,
          groupName: item.groupName,
          taskTitle: item.taskTitle,
          taskType: item.taskType,
          parentTitle: item.parentTitle,
          formattedTargetDate,
          formattedStartDate: item.startDate ? formatTurkishDate(item.startDate) : null,
        });

        const resendRes = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${resendApiKey}`,
          },
          body: JSON.stringify({
            from: "Finish & Click <onboarding@resend.dev>",
            to: item.recipientEmail,
            subject,
            html,
          }),
        });

        if (!resendRes.ok) {
          const errBody = await resendRes.text();
          console.error(
            `[send-deadline-reminders] Gönderim hatası (${item.recipientEmail}, task=${item.taskId}):`,
            resendRes.status,
            errBody
          );
          errors.push({
            taskId: item.taskId,
            email: item.recipientEmail,
            error: errBody,
          });
          failCount++;
          return;
        }

        sentCount++;
        logsToInsert.push({
          task_id: item.taskId,
          recipient_email: item.recipientEmail,
          target_date: item.targetDate,
        });
      })
    );

    if (logsToInsert.length > 0) {
      const { error: logInsertErr } = await supabase
        .from("task_reminder_logs")
        .upsert(logsToInsert, {
          onConflict: "task_id,recipient_email,target_date",
          ignoreDuplicates: true,
        });

      if (logInsertErr) {
        console.error("Hatırlatma logları kaydedilemedi:", logInsertErr);
      }
    }

    console.log(
      `[send-deadline-reminders] Tamamlandı. Gönderilen: ${sentCount}, Başarısız: ${failCount}`
    );

    return jsonResponse({
      success: true,
      targetDate,
      dryRun: false,
      tasksMatched: tasks.length,
      sentCount,
      failCount,
      errors: errors.length > 0 ? errors : undefined,
    });
  } catch (err) {
    console.error("[send-deadline-reminders] Beklenmeyen hata:", err);
    return jsonResponse({ error: "Internal server error" }, 500);
  }
});

// =============================================================================
// Yardımcı Fonksiyonlar
// =============================================================================

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/** Verilen saat diliminde bugüne 1 gün ekleyip YYYY-MM-DD döndürür */
function getTomorrowDateInTimezone(timeZone: string): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const todayStr = formatter.format(new Date()); // YYYY-MM-DD
  const [year, month, day] = todayStr.split("-").map(Number);
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  utcDate.setUTCDate(utcDate.getUTCDate() + 1);
  return utcDate.toISOString().slice(0, 10);
}

/** YYYY-MM-DD tarihini Türkçe okunur formata çevirir (ör. 31 Aralık 2026) */
function formatTurkishDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat("tr-TR", {
    timeZone: "UTC",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

interface ReminderEmailParams {
  workspaceName: string;
  groupName: string;
  taskTitle: string;
  taskType: "Görev" | "Alt Görev";
  parentTitle: string;
  formattedTargetDate: string;
  formattedStartDate: string | null;
}

function buildReminderEmailHtml(p: ReminderEmailParams): string {
  const subtaskRow =
    p.taskType === "Alt Görev"
      ? `
      <tr>
        <td style="padding:0 0 16px;">
          <span style="font-size:12px;color:#636e72;text-transform:uppercase;letter-spacing:0.5px;">Üst Görev</span><br/>
          <span style="font-size:15px;color:#2d3436;font-weight:500;">${escapeHtml(p.parentTitle)}</span>
        </td>
      </tr>`
      : "";

  const dateRangeText = p.formattedStartDate
    ? `${escapeHtml(p.formattedStartDate)} → ${escapeHtml(p.formattedTargetDate)}`
    : escapeHtml(p.formattedTargetDate);

  return `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>Görev Hatırlatması</title>
</head>
<body style="margin:0;padding:0;background-color:#f0f0f5;font-family:'Segoe UI','Helvetica Neue',Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f0f0f5;">
    <tr>
      <td align="center" style="padding:40px 16px;">
        <table role="presentation" width="520" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
          <tr>
            <td style="background:linear-gradient(135deg,#e17055 0%,#fdcb6e 100%);padding:28px 32px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td>
                    <span style="font-size:22px;">⏰</span>
                    <span style="font-size:20px;font-weight:700;color:#ffffff;vertical-align:middle;margin-left:8px;">Yarın Teslim Tarihi!</span>
                  </td>
                </tr>
                <tr>
                  <td style="padding-top:8px;">
                    <span style="font-size:13px;color:rgba(255,255,255,0.92);">${escapeHtml(p.workspaceName)}&nbsp;&nbsp;•&nbsp;&nbsp;${escapeHtml(p.groupName)}</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 32px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="padding:0 0 12px;">
                    <span style="font-size:14px;color:#2d3436;line-height:1.5;">
                      Merhaba, aşağıdaki ${p.taskType.toLowerCase()} için bitiş tarihi <strong>yarın</strong>. Bu görevi yapmayı unutmayın!
                    </span>
                  </td>
                </tr>
                <tr>
                  <td style="padding:0 0 4px;">
                    <span style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#b2bec3;font-weight:600;">${p.taskType}</span>
                  </td>
                </tr>
                <tr>
                  <td style="padding:0 0 20px;">
                    <span style="font-size:20px;font-weight:700;color:#2d3436;">${escapeHtml(p.taskTitle)}</span>
                  </td>
                </tr>
                ${subtaskRow}
                <tr>
                  <td style="padding:0 0 6px;">
                    <span style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#b2bec3;font-weight:600;">Zaman Çizelgesi / Bitiş Tarihi</span>
                  </td>
                </tr>
                <tr>
                  <td style="padding:4px 0 0;">
                    <span style="display:inline-block;padding:8px 16px;border-radius:12px;font-size:13px;font-weight:700;color:#d35400;background-color:#fff3e0;border:1px solid #ffe0b2;">
                      ${dateRangeText}
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 32px;background-color:#f8f9fa;border-top:1px solid #eef0f2;">
              <span style="font-size:11px;color:#b2bec3;line-height:1.5;">
                Bu hatırlatma, <strong>"${escapeHtml(p.workspaceName)}"</strong> çalışma alanındaki tamamlanmamış göreviniz için gönderildi.<br/>
                Finish &amp; Click tarafından gönderildi
              </span>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
