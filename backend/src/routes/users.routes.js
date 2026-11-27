import { Router } from "express";
import { login, register, addToHistory, getUserHistory, deleteHistory } from "../controllers/user.controller.js";

const router = Router();

/* =================== Router ========================== */
router.route("/login").post(login);
router.route("/register").post(register);
router.route("/add_to_activity").post(addToHistory);
router.route("/get_all_activity").get(getUserHistory);
router.route("/activity/:id").delete(deleteHistory);

export default router;
