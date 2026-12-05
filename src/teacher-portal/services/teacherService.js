import { change, logActivity } from "./store.js";
import { isValidEmail, isValidPhone } from "../../shared/utils/validation.js";

export const teacherService = {
  updateContact(email, phone) {
    return change((db) => {
      if (!isValidEmail(email) || !isValidPhone(phone))
        throw Error("Enter a valid email address and phone number.");
      Object.assign(db.teachers[0], {
        email: email.trim(),
        phone: phone.trim(),
      });
      logActivity(db, "Contact information updated");
    });
  },
  updatePhoto(photoUrl) {
    return change((db) => {
      if (!photoUrl || typeof photoUrl !== "string")
        throw Error("Choose a valid profile image.");
      db.teachers[0].photo = photoUrl.trim();
      logActivity(db, "Profile photograph updated");
    });
  },
  preference(key, value) {
    return change((db) => {
      if (key in db.preferences) {
        db.preferences[key] =
          typeof db.preferences[key] === "boolean" ? Boolean(value) : value;
      }
    });
  },
};

export const notificationService = {
  read(id) {
    return change((db) => {
      db.notifications.forEach((n) => {
        if (!id || n.id === id) n.read = true;
      });
    });
  },
  archive(id, archived = true) {
    return change((db) => {
      db.notifications.forEach((n) => {
        if (!id || n.id === id) {
          n.archived = Boolean(archived);
          if (archived) n.read = true;
        }
      });
    });
  },
};
