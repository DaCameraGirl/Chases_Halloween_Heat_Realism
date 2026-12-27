# Physical controller acceptance

Status: **not yet tested on physical hardware**. The automated browser test uses a simulated standard-mapping gamepad; it does not establish hardware, wireless, OS, or browser compatibility.

On the HP, connect an Xbox-compatible controller by USB or Bluetooth and open the candidate build in Edge. Start with a fresh or backed-up save. Note the build commit, controller model, connection type, Windows and Edge versions, graphics preset, and any failures. If Edge does not detect the pad, press a controller button and check its connection in Windows. Repeat the disconnect and reconnect checks using the connection method normally used to play.

1. At the title screen, use the D-pad and A to start. Open Settings with the controller; adjust controller dead zone and look sensitivity, back out, and verify the values persist after reopening the game.
2. On foot, move in every direction, release the sticks to confirm no drift, hold and release RB to sprint, and use the right stick and R3 to look and change camera distance. Check inverted look if desired. Confirm prompts switch between controller and keyboard/mouse when each is used.
3. Follow the objective arrow and minimap on foot. Use X to interact, A to jump, Y to use the active weapon, B to rest, and D-pad up to wave. Complete all five mission stops.
4. Near a usable car, use LB to enter. Steer with the left stick, accelerate with RT, brake and reverse with LT, then park and use LB to exit. Also check left-stick forward/reverse. Drive to all seven destinations and verify collisions and recovery at corners.
5. Use Start to pause and resume. Navigate menus with the D-pad, A and B; adjust a range and a quality selection. Save, return to title, and continue to confirm progress and position.
6. While moving and sprinting, disconnect the controller. Confirm the game pauses and movement stops. Reconnect, press a button, resume and repeat movement, driving, interaction and menu checks. Test keyboard and mouse after switching devices.
7. Record any drift, missed inputs, incorrect prompts, unsafe movement after disconnection, camera problems, or difficulty reaching an objective. Capture a short video with sound and save the results alongside the build identifier. Do not mark physical acceptance complete until the whole run passes.

Use the game's configured dead zone to accommodate the controller; a larger dead zone reduces drift but also reduces sensitivity near center. These instructions are for the browser build. Each packaged application requires its own install, input, lifecycle, and save acceptance.
