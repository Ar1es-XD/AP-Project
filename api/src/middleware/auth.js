import { query } from '../lib/db.js';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 
'dev-secret-key-must-be-long-enough-32-chars';
if(!JWT_SECRET) {
    throw new Error('JWT_SECRET environment variable is required');
}

export const authGuard = async (req,res,next) =>{
    const authHeader = req.headers.authorization;
    if(!authHeader || !authHeader.startsWith('Bearer ')){
        return res.status(401).json({
            error: {code: 'Unauthorized',message: "Missing or malformed auth header"}
        });
    }

    const token = authHeader.split(' ')[1];
    let payload;
    try {
        payload = jwt.verify(token, JWT_SECRET);
    } catch {
        return res.status(401).json({error: {code: 'Invalid_Token', message: 'Token is invalid or expired'}});
    }
    try {
        const {rows} = await query(
            `SELECT u.token_version, ARRAY(SELECT role FROM user_hospital_role
              WHERE user_id = u.user_id AND hospital_id = $2)::text[] AS roles
             FROM app_user u WHERE u.user_id = $1 AND u.is_active`, [payload.userId, payload.hospitalId]);
        if (!rows.length || rows[0].token_version !== payload.tokenVersion) {
            return res.status(401).json({error: {code: 'Invalid_Token', message: 'Token is invalid or expired'}});
        }
        req.user = {
            userId: payload.userId,
            email: payload.email,
            fullName : payload.fullName,
            hospitalId : payload.hospitalId,
            roles: rows[0].roles,
            departmentId: payload.departmentId || null
        };
        next();
    }catch(err){
        return next(err);
    }
};

export const requireRole = (...allowedRoles) =>{
    return (req,res,next) => {
        if(!req.user || !req.user.roles || !Array.isArray(req.user.roles)){
            return res.status(403).json({
                error:{code:'Forbidden',message:`Requires one of roles:${allowedRoles.join(',')}`}
            });
        }
        const hasRole = req.user.roles.some((role) => allowedRoles.includes(role));
        if(!hasRole){
            return res.status(403).json({
                error:{code:'Forbidden' , message: `Requires one of roles: ${allowedRoles.join(',')}`}
            });
        }
        next();
    };
};

export const requireHospital = (req,res,next) => {
    const targetHospitalId = req.params.hospitalId || req.query.hospitalId || req.body?.hospital_id;
    if(targetHospitalId && req.user?.hospitalId && req.user.hospitalId !== targetHospitalId){
        if(!req.user.roles.includes('CITY_VIEWER')){
            return res.status(403).json({
                error:{code:"Cross_Hospital_Forbidden",message:"Access denied: Tenant isolation policy"}
            });
        }
    }
    next();
};