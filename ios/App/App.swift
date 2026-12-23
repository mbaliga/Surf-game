import UIKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(_ app: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool { true }
}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    private let game = GameController()

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let w = UIWindow(windowScene: scene)
        w.backgroundColor = UIColor(named: "Sea")
        w.rootViewController = game
        w.makeKeyAndVisible()
        window = w
    }

    // A call, Control Centre, the app switcher or going home: the sea holds still and goes quiet.
    func sceneWillResignActive(_ scene: UIScene) { game.away(true) }
    func sceneDidBecomeActive(_ scene: UIScene) { game.away(false) }
}
