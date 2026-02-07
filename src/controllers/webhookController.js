const dialogManager = require('../bot/dialog-manager');

exports.handleWebhook = async (req, res, next) => {
    try {
        console.log('Received webhook:', JSON.stringify(req.body, null, 2));
        const response = await dialogManager.handleMessage(req.body);
        res.json(response);
    } catch (error) {
        next(error);
    }
};
