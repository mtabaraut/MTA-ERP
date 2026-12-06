import {useAuth} from "../../../shared/context/AuthContext.jsx";
import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import {
  CalendarDays,
  CheckCircle2,
  Megaphone,
  Users,
} from "lucide-react";
import {
  Button,
  EmptyState,
  FilesList,
  PageHeader,
  Panel,
  StatusBadge,
} from "../../../shared/components/ui/index.jsx";
import { displayDate } from "../../../shared/utils/dates.js";
import { useTeacherPortal } from "../../hooks/useTeacherPortal.js";
import { noticeService } from "../../services/noticeService.js";

export default function NoticeDetails() {
  const {session}=useAuth();
  const { db, run } = useTeacherPortal();
  const { noticeId } = useParams();
  const notice = (db.notices || []).find((n) => n.id === noticeId);

  useEffect(() => {
    if (session.mode!=="Preview" && notice && !notice.read) {
      run(noticeService.markRead(notice.id, true));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notice?.id]);

  if (!notice) {
    return (
      <>
        <Link className="text-btn" to="/teacher/notices">
          All notices
        </Link>
        <EmptyState
          title="Notice unavailable"
          detail="Choose another circular from Notices & notifications."
        />
      </>
    );
  }

  const ack = (db.noticeAcknowledgements || []).find(
    (a) => a.noticeId === notice.id && a.teacherId === db.teachers[0]?.id,
  );

  return (
    <>
      <Link className="text-btn" to="/teacher/notices">
        All notices
      </Link>

      <PageHeader
        title={notice.title}
        subtitle={`${notice.category} · Published by ${notice.publishedBy}`}
      >
        <StatusBadge>{notice.priority}</StatusBadge>
        {notice.acknowledgementRequired && (
          <Button
            kind={ack ? "" : "primary"}
            icon={CheckCircle2}
            disabled={Boolean(ack)}
            onClick={() =>
              run(
                noticeService.acknowledge(notice.id),
                "Notice acknowledgement recorded",
              )
            }
          >
            {ack ? "Acknowledged" : "Acknowledge notice"}
          </Button>
        )}
      </PageHeader>

      <div className="info-strip">
        <div>
          <CalendarDays size={18} />
          {displayDate(notice.publishedDate, {
            day: "numeric",
            month: "long",
            year: "numeric",
          })}
        </div>
        <div>
          <Users size={18} />
          Audience: {notice.audience}
        </div>
        {ack && (
          <div>
            <CheckCircle2 size={18} />
            Acknowledged on {displayDate(ack.acknowledgedAt)}
          </div>
        )}
      </div>

      <Panel title="Circular details" icon={Megaphone}>
        <div className="padded prose">
          <p>{notice.content}</p>
          <h3>Attachments</h3>
          {notice.attachments?.length ? (
            <FilesList files={notice.attachments} />
          ) : (
            <p>No attachments included.</p>
          )}
        </div>
      </Panel>
    </>
  );
}
